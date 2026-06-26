#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { compress } from './compressor.js';
import { formatRatio } from './tokenizer.js';
import { Level, type CompressOptions } from './types.js';

const HELP = `context-compactor — compress LLM prompts / context to save tokens

USAGE:
  context-compactor [FILE] [options]
  cat prompt.txt | context-compactor [options]

OPTIONS:
  -q, --query <text>   Query the context will answer (drives relevance ranking)
  -b, --budget <n>     Target token budget; trims until the output fits
  -l, --level <0-3>    Aggressiveness: 0 lossless, 1 light, 2 medium, 3 aggressive
                       (default: 1; budget implies 3 unless overridden)
      --code           Treat the whole input as source code (strip all comments)
  -s, --stats          Print compression stats to stderr
  -j, --json           Emit {"compressed", "stats"} as JSON on stdout
  -h, --help           Show this help

EXAMPLES:
  context-compactor README.md --stats
  context-compactor docs.txt -b 500 -q "how do retries work?" -s
  cat huge_context.txt | context-compactor -l 2 > small_context.txt
`;

interface ParsedArgs {
  file?: string;
  options: CompressOptions;
  stats: boolean;
  json: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): ParsedArgs {
  const options: CompressOptions = {};
  let file: string | undefined;
  let stats = false;
  let json = false;
  let help = false;
  let levelExplicit = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${arg}`);
      return v;
    };
    switch (arg) {
      case '-q':
      case '--query':
        options.query = next();
        break;
      case '-b':
      case '--budget': {
        const n = Number(next());
        if (!Number.isFinite(n) || n <= 0) throw new Error('--budget must be a positive number');
        options.budget = Math.floor(n);
        break;
      }
      case '-l':
      case '--level': {
        const n = Number(next());
        if (!Number.isInteger(n) || n < 0 || n > 3) throw new Error('--level must be 0-3');
        options.level = n as Level;
        levelExplicit = true;
        break;
      }
      case '--code':
        options.code = true;
        break;
      case '-s':
      case '--stats':
        stats = true;
        break;
      case '-j':
      case '--json':
        json = true;
        break;
      case '-h':
      case '--help':
        help = true;
        break;
      default:
        if (arg !== undefined && arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
        if (file !== undefined) throw new Error(`Unexpected extra argument: ${arg}`);
        file = arg;
    }
  }

  // A budget implies aggressive trimming unless the user pinned a level.
  if (options.budget != null && !levelExplicit) options.level = Level.Aggressive;

  return { file, options, stats, json, help };
}

function readInput(file: string | undefined): string {
  if (file) return readFileSync(file, 'utf8');
  return readFileSync(0, 'utf8'); // fd 0 = stdin
}

function main(): void {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`error: ${(err as Error).message}\n\n${HELP}`);
    process.exit(2);
  }

  if (parsed.help) {
    process.stdout.write(HELP);
    return;
  }

  let input: string;
  try {
    input = readInput(parsed.file);
  } catch (err) {
    process.stderr.write(`error: cannot read input: ${(err as Error).message}\n`);
    process.exit(1);
    return;
  }

  const result = compress(input, parsed.options);

  if (parsed.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    process.stdout.write(result.compressed);
    if (!result.compressed.endsWith('\n')) process.stdout.write('\n');
  }

  if (parsed.stats) {
    const s = result.stats;
    const lines = [
      '── compression stats ───────────────',
      `  original    : ${s.originalTokens} tokens`,
      `  compressed  : ${s.compressedTokens} tokens`,
      `  saved       : ${s.savedTokens} tokens (${formatRatio(s.ratio)})`,
      `  techniques  : ${s.appliedTechniques.join(', ') || '(none)'}`,
    ];
    if (s.budget != null) {
      lines.push(`  budget      : ${s.budget} tokens — ${s.withinBudget ? 'OK ✓' : 'OVER ✗'}`);
    }
    lines.push('────────────────────────────────────');
    process.stderr.write(lines.join('\n') + '\n');
  }
}

main();
