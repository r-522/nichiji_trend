#!/usr/bin/env node
/**
 * geo-forge — a zero-dependency CLI for the llms.txt spec and GEO scoring.
 *
 * Commands:
 *   geo-forge generate <dir> --base-url <url> [--name <n>] [--full] [--out <dir>]
 *   geo-forge validate <file>
 *   geo-forge score <file> [--html]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { generate } from "./generate.js";
import { validate } from "./validate.js";
import { score } from "./score.js";

const VERSION = "1.0.0";

function main(argv: string[]): number {
  const [command, ...rest] = argv;
  const { positionals, flags } = parseArgs(rest);

  switch (command) {
    case "generate":
      return cmdGenerate(positionals, flags);
    case "validate":
      return cmdValidate(positionals);
    case "score":
      return cmdScore(positionals, flags);
    case "version":
    case "--version":
    case "-v":
      console.log(`geo-forge ${VERSION}`);
      return 0;
    case undefined:
    case "help":
    case "--help":
    case "-h":
      printUsage();
      return command === undefined ? 1 : 0;
    default:
      err(`Unknown command: ${command}`);
      printUsage();
      return 1;
  }
}

/* ------------------------------- commands --------------------------------- */

function cmdGenerate(pos: string[], flags: Flags): number {
  const root = pos[0];
  if (!root) return err("generate: missing <dir> argument.");
  const baseUrl = str(flags, "base-url") ?? "https://example.com";
  const name =
    str(flags, "name") ?? titleCase(basename(root.replace(/\/+$/, "")) || "Site");

  const res = generate({
    root,
    baseUrl,
    siteName: name,
    summary: str(flags, "summary"),
    full: bool(flags, "full"),
  });

  const outDir = str(flags, "out");
  if (outDir) {
    writeFileSync(join(outDir, "llms.txt"), res.llmsTxt);
    info(`Wrote ${join(outDir, "llms.txt")} (${res.pageCount} pages, ${res.sections.length} sections).`);
    if (res.llmsFullTxt) {
      writeFileSync(join(outDir, "llms-full.txt"), res.llmsFullTxt);
      info(`Wrote ${join(outDir, "llms-full.txt")}.`);
    }
  } else {
    process.stdout.write(res.llmsTxt);
    if (res.llmsFullTxt) {
      process.stdout.write("\n" + "=".repeat(60) + " llms-full.txt\n\n");
      process.stdout.write(res.llmsFullTxt);
    }
  }
  return 0;
}

function cmdValidate(pos: string[]): number {
  const file = pos[0];
  if (!file) return err("validate: missing <file> argument.");
  const result = validate(readFileSync(file, "utf8"));

  console.log(bold(`\nValidating ${file}`));
  if (result.structure.title) {
    console.log(`  Title:   ${result.structure.title}`);
    console.log(`  Summary: ${result.structure.summary ?? "(none)"}`);
    console.log(`  Sections: ${result.structure.sections.map((s) => `${s.name} (${s.links})`).join(", ") || "(none)"}`);
  }
  for (const e of result.errors) console.log(red(`  ✗ ${e}`));
  for (const w of result.warnings) console.log(yellow(`  ⚠ ${w}`));

  if (result.ok) {
    console.log(green(`\n✓ Valid llms.txt${result.warnings.length ? ` (${result.warnings.length} warning(s))` : ""}.\n`));
    return 0;
  }
  console.log(red(`\n✗ Invalid: ${result.errors.length} error(s).\n`));
  return 1;
}

function cmdScore(pos: string[], flags: Flags): number {
  const file = pos[0];
  if (!file) return err("score: missing <file> argument.");
  const raw = readFileSync(file, "utf8");
  const isHtml = bool(flags, "html") || /\.html?$/i.test(extname(file));
  const report = score(raw, { isHtml, currentYear: 2026 });

  console.log(bold(`\nGEO score for ${file}`));
  console.log(`  ${scoreBar(report.score)}  ${report.score}/100  —  ${report.grade}`);
  console.log(`  ${report.wordCount} words\n`);
  console.log(bold("  Factors"));
  for (const f of report.factors) {
    const pct = Math.round(f.ratio * 100);
    console.log(`  ${miniBar(f.ratio)} ${String(pct).padStart(3)}%  ${f.label}`);
    console.log(dim(`         ${f.detail}`));
  }
  if (report.recommendations.length) {
    console.log(bold("\n  Top recommendations"));
    report.recommendations.slice(0, 5).forEach((r, i) =>
      console.log(`  ${i + 1}. ${r}`),
    );
  }
  console.log("");
  return 0;
}

/* ------------------------------ arg parsing ------------------------------- */

type Flags = Map<string, string | boolean>;

function parseArgs(args: string[]): { positionals: string[]; flags: Flags } {
  const positionals: string[] = [];
  const flags: Flags = new Map();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags.set(key, next);
        i++;
      } else {
        flags.set(key, true);
      }
    } else {
      positionals.push(a);
    }
  }
  return { positionals, flags };
}

const str = (f: Flags, k: string): string | undefined =>
  typeof f.get(k) === "string" ? (f.get(k) as string) : undefined;
const bool = (f: Flags, k: string): boolean => f.get(k) === true || f.get(k) === "true";

/* -------------------------------- output ---------------------------------- */

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code: string) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = wrap("1");
const dim = wrap("2");
const red = wrap("31");
const green = wrap("32");
const yellow = wrap("33");

function scoreBar(score: number): string {
  const filled = Math.round((score / 100) * 20);
  return `[${"█".repeat(filled)}${"░".repeat(20 - filled)}]`;
}
function miniBar(ratio: number): string {
  const filled = Math.round(ratio * 10);
  return `[${"█".repeat(filled)}${"░".repeat(10 - filled)}]`;
}

function info(msg: string): void {
  console.log(green("✓ ") + msg);
}
function err(msg: string): number {
  console.error(red("error: ") + msg);
  return 1;
}

function titleCase(s: string): string {
  return s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

function printUsage(): void {
  console.log(`geo-forge ${VERSION} — llms.txt + GEO toolkit

USAGE
  geo-forge generate <dir> [options]   Build an llms.txt index from a content dir
  geo-forge validate <file>            Check an llms.txt against the spec
  geo-forge score <file> [--html]      Score a page for AI-search citability (GEO)
  geo-forge version

GENERATE OPTIONS
  --base-url <url>   Public base URL for links        (default https://example.com)
  --name <name>      Project name for the H1          (default: dir name)
  --summary <text>   Blockquote summary line          (default: auto-generated)
  --full             Also emit llms-full.txt (inlined page content)
  --out <dir>        Write files to <dir> instead of stdout

EXAMPLES
  geo-forge generate ./docs --base-url https://acme.dev --name "Acme Docs" --full --out .
  geo-forge validate ./llms.txt
  geo-forge score ./blog/post.md
`);
}

process.exit(main(process.argv.slice(2)));
