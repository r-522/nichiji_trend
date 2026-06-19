#!/usr/bin/env node
// context-prism CLI.
//
// Commands:
//   prism list    [workspace]                 Level 0 metadata index + token cost
//   prism route   "<query>" [workspace]       which skills a query activates
//   prism context "<query>" [workspace] [--level 0|1|2]
//                                             the actual context block an agent gets
//   prism bench   "<query>" [workspace]       progressive vs naive token usage
//   prism lint    [workspace]                 validate AGENTS.md + skills
//   prism init    <dir>                       scaffold a new workspace
//
// If no workspace path is given, the bundled examples/workspace is used.

import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { loadWorkspace } from "./loader.js";
import { route } from "./router.js";
import { lintWorkspace } from "./linter.js";
import { scaffold } from "./scaffold.js";
import { DisclosureLevel } from "./types.js";
import {
  discloseContext,
  metadataIndex,
  naiveWorkspaceTokens,
  savingsPct,
} from "./discloser.js";
import { estimateTokens, fmtTokens } from "./tokens.js";

const HERE = dirname(fileURLToPath(import.meta.url));
// dist/src/cli.js -> ../../examples/workspace (examples sits next to dist/).
const DEFAULT_WS = resolve(HERE, "..", "..", "examples", "workspace");

interface Parsed {
  positionals: string[];
  level: DisclosureLevel;
}

function parseArgs(args: string[]): Parsed {
  const positionals: string[] = [];
  let level = DisclosureLevel.Resource; // default: full disclosure for matched skills
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--level") {
      const n = Number(args[++i]);
      if (n === 0 || n === 1 || n === 2) level = n as DisclosureLevel;
    } else {
      positionals.push(a);
    }
  }
  return { positionals, level };
}

function resolveWs(maybePath: string | undefined): string {
  return maybePath ? resolve(maybePath) : DEFAULT_WS;
}

function main(): number {
  const [, , cmd, ...rest] = process.argv;
  const { positionals, level } = parseArgs(rest);

  switch (cmd) {
    case "list": {
      const ws = loadWorkspace(resolveWs(positionals[0]));
      console.log(`workspace: ${ws.root}`);
      console.log(`skills: ${ws.skills.length}\n`);
      console.log(metadataIndex(ws.skills));
      const lvl0 = estimateTokens(metadataIndex(ws.skills));
      console.log(`\nLevel 0 (always resident): ~${fmtTokens(lvl0)} tokens`);
      console.log(`Naive full dump:           ~${fmtTokens(naiveWorkspaceTokens(ws))} tokens`);
      return 0;
    }

    case "route": {
      const query = positionals[0];
      if (!query) return usage("route needs a query");
      const ws = loadWorkspace(resolveWs(positionals[1]));
      const matches = route(ws.skills, query);
      if (matches.length === 0) {
        console.log(`no skills matched: "${query}"`);
        return 0;
      }
      console.log(`query: "${query}"\n`);
      for (const m of matches) {
        console.log(`  [${m.score}] ${m.skill.id} — hits: ${m.hits.join(", ")}`);
      }
      return 0;
    }

    case "context": {
      const query = positionals[0];
      if (!query) return usage("context needs a query");
      const ws = loadWorkspace(resolveWs(positionals[1]));
      const matches = route(ws.skills, query);
      const result = discloseContext(ws, matches, level);
      console.log(`# Context disclosed up to Level ${level} for: "${query}"`);
      console.log(`# disclosed skills: ${result.disclosed.join(", ") || "(none)"}`);
      console.log(`# ~${fmtTokens(result.disclosedTokens)} tokens ` +
        `(naive dump would be ~${fmtTokens(result.naiveTokens)}, saving ${savingsPct(result)}%)`);
      console.log("\n" + "=".repeat(60) + "\n");
      console.log(result.context);
      return 0;
    }

    case "bench": {
      const query = positionals[0];
      if (!query) return usage("bench needs a query");
      const ws = loadWorkspace(resolveWs(positionals[1]));
      const matches = route(ws.skills, query);
      console.log(`query: "${query}"`);
      console.log(`matched skills: ${matches.map((m) => m.skill.id).join(", ") || "(none)"}\n`);
      console.log("level                         tokens   vs naive");
      console.log("-----------------------------------------------");
      const naive = naiveWorkspaceTokens(ws);
      for (const lvl of [DisclosureLevel.Metadata, DisclosureLevel.Body, DisclosureLevel.Resource]) {
        const r = discloseContext(ws, matches, lvl);
        const label = ["0 metadata", "1 +bodies ", "2 +resources"][lvl]!;
        const pct = savingsPct(r);
        console.log(
          `${label.padEnd(28)} ${String(fmtTokens(r.disclosedTokens)).padStart(7)}   -${pct}%`,
        );
      }
      console.log(`\nnaive full dump:             ${String(fmtTokens(naive)).padStart(7)}    (baseline)`);
      return 0;
    }

    case "lint": {
      const ws = loadWorkspace(resolveWs(positionals[0]));
      const issues = lintWorkspace(ws);
      if (issues.length === 0) {
        console.log(`✓ ${ws.root}: no issues (${ws.skills.length} skills)`);
        return 0;
      }
      let errors = 0;
      for (const it of issues) {
        if (it.level === "error") errors++;
        const tag = it.level === "error" ? "ERROR" : "warn ";
        console.log(`${tag}  ${it.where}: ${it.message}`);
      }
      console.log(`\n${issues.length} issue(s), ${errors} error(s)`);
      return errors > 0 ? 1 : 0;
    }

    case "init": {
      const dir = positionals[0];
      if (!dir) return usage("init needs a target directory");
      const written = scaffold(resolve(dir));
      console.log(`scaffolded ${written.length} file(s) into ${resolve(dir)}:`);
      for (const f of written) console.log(`  + ${f}`);
      console.log(`\nnext: prism lint ${dir}`);
      return 0;
    }

    default:
      return usage(cmd ? `unknown command: ${cmd}` : "no command given");
  }
}

function usage(msg: string): number {
  console.error(`error: ${msg}\n`);
  console.error("usage:");
  console.error('  prism list    [workspace]');
  console.error('  prism route   "<query>" [workspace]');
  console.error('  prism context "<query>" [workspace] [--level 0|1|2]');
  console.error('  prism bench   "<query>" [workspace]');
  console.error('  prism lint    [workspace]');
  console.error("  prism init    <dir>");
  return 2;
}

process.exit(main());
