#!/usr/bin/env node --experimental-strip-types
/**
 * skillforge CLI — drive the SKILL.md progressive-disclosure runtime.
 *
 *   skillforge list                 [--dir DIR]
 *   skillforge discover             [--dir DIR]            (Discovery stage report)
 *   skillforge search "<task>"      [--dir DIR] [--threshold N] [--limit N]
 *   skillforge show <name>          [--dir DIR]            (Activation stage)
 *   skillforge run <name> <script>  [--dir DIR] [-- args]  (Execution stage)
 *   skillforge validate             [--dir DIR]
 */
import { loadRegistry } from "./registry.ts";
import { validateSkill } from "./validator.ts";
import { runScript } from "./executor.ts";
import { activate, cardCost, discover, estimateTokens } from "./disclosure.ts";

interface Args {
  command: string;
  positionals: string[];
  flags: Record<string, string>;
  passthrough: string[];
}

function parseArgs(argv: string[]): Args {
  const [command = "help", ...rest] = argv;
  const positionals: string[] = [];
  const flags: Record<string, string> = {};
  const passthrough: string[] = [];

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === "--") {
      passthrough.push(...rest.slice(i + 1));
      break;
    }
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = rest[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = "true";
      }
    } else {
      positionals.push(arg);
    }
  }

  return { command, positionals, flags, passthrough };
}

function dirOf(flags: Record<string, string>): string {
  return flags.dir ?? "skills";
}

const HELP = `skillforge — a SKILL.md progressive-disclosure runtime

Usage:
  skillforge list                       List discovered skills
  skillforge discover                   Discovery-stage context report
  skillforge search "<task>"            Match a task to skills (Activation)
  skillforge show <name>                Print a skill's full instructions
  skillforge run <name> <script> [-- a] Execute a skill's bundled script
  skillforge validate                   Validate skills against the spec

Options:
  --dir DIR          Skills directory (default: ./skills)
  --threshold N      Activation score threshold for search (default: 0.2)
  --limit N          Max search results (default: 10)
`;

async function main(): Promise<number> {
  const { command, positionals, flags, passthrough } = parseArgs(process.argv.slice(2));

  if (command === "help" || flags.help) {
    process.stdout.write(HELP);
    return 0;
  }

  if (command === "list") {
    const reg = await loadRegistry(dirOf(flags));
    console.log(`Found ${reg.size} skill(s) in ${dirOf(flags)}/:\n`);
    for (const s of reg.list()) {
      const v = s.meta.version ? ` v${s.meta.version}` : "";
      console.log(`  • ${s.meta.name}${v}\n    ${s.meta.description}`);
    }
    return 0;
  }

  if (command === "discover") {
    const reg = await loadRegistry(dirOf(flags));
    const report = discover(reg);
    console.log(`Discovery stage — ${report.skillCount} skill(s) visible`);
    console.log(`Total Discovery context: ~${report.contextTokens} tokens\n`);
    for (const c of report.cards) {
      console.log(`  [~${cardCost(c)} tok] ${c.name}: ${c.description}`);
    }
    console.log(
      `\nProgressive disclosure keeps full instructions out of context until a` +
        ` task activates a skill.`,
    );
    return 0;
  }

  if (command === "search") {
    const task = positionals.join(" ").trim();
    if (!task) {
      console.error('search requires a task string, e.g. search "summarize a pdf"');
      return 2;
    }
    const reg = await loadRegistry(dirOf(flags));
    const report = activate(reg, task, {
      threshold: flags.threshold ? Number(flags.threshold) : undefined,
      limit: flags.limit ? Number(flags.limit) : undefined,
    });

    console.log(`Task: "${task}"\n`);
    if (report.matches.length === 0) {
      console.log("No skill cleared the activation threshold.");
      return 0;
    }
    console.log("Matched skills (Discovery → Activation candidates):");
    for (const m of report.matches) {
      const pct = (m.score * 100).toFixed(0);
      console.log(
        `  ${pct.padStart(3)}%  ${m.card.name}  (terms: ${m.matchedTerms.join(", ")})`,
      );
    }
    if (report.activated) {
      console.log(
        `\n→ Activating "${report.activated.meta.name}": loading ` +
          `~${report.activationTokens} tokens of instructions into context.`,
      );
    }
    return 0;
  }

  if (command === "show") {
    const name = positionals[0];
    if (!name) {
      console.error("show requires a skill name");
      return 2;
    }
    const reg = await loadRegistry(dirOf(flags));
    const skill = reg.get(name);
    if (!skill) {
      console.error(`no skill named "${name}" (try: skillforge list)`);
      return 1;
    }
    console.log(`# ${skill.meta.name}\n`);
    console.log(`${skill.meta.description}\n`);
    if (skill.meta.scripts) {
      console.log(`Scripts: ${Object.keys(skill.meta.scripts).join(", ")}`);
    }
    console.log(`Activation cost: ~${estimateTokens(skill.body)} tokens\n`);
    console.log("--- instructions ---\n");
    console.log(skill.body);
    return 0;
  }

  if (command === "run") {
    const [name, script] = positionals;
    if (!name || !script) {
      console.error("run requires <name> <script>");
      return 2;
    }
    const reg = await loadRegistry(dirOf(flags));
    const skill = reg.get(name);
    if (!skill) {
      console.error(`no skill named "${name}"`);
      return 1;
    }
    const result = await runScript(skill, script, passthrough);
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.exitCode !== 0) {
      console.error(`\n[exit ${result.exitCode}] ${result.command}`);
    }
    return result.exitCode;
  }

  if (command === "validate") {
    const reg = await loadRegistry(dirOf(flags));
    let failures = 0;
    for (const skill of reg.list()) {
      const r = validateSkill(skill);
      const badge = r.ok ? "OK  " : "FAIL";
      console.log(`[${badge}] ${r.name}`);
      for (const e of r.errors) console.log(`        error:   ${e}`);
      for (const w of r.warnings) console.log(`        warning: ${w}`);
      if (!r.ok) failures++;
    }
    console.log(`\n${reg.size - failures}/${reg.size} skill(s) valid.`);
    return failures === 0 ? 0 : 1;
  }

  console.error(`unknown command: ${command}\n`);
  process.stdout.write(HELP);
  return 2;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
