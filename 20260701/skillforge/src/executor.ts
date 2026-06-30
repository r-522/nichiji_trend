/**
 * Execution stage: safely run a skill's declared bundled script.
 *
 * Only scripts explicitly declared in the skill's frontmatter `scripts:` map
 * may be run — arbitrary paths are rejected. Currently `.js`/`.mjs` scripts are
 * executed with the same Node binary running skillforge; `.sh` scripts run via
 * the system shell. This keeps the Execution layer auditable.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolveScript } from "./skill.ts";
import type { ExecutionResult, Skill } from "./types.ts";

/** Decide the interpreter argv for a given script path. */
function commandFor(scriptPath: string, args: string[]): string[] {
  if (scriptPath.endsWith(".js") || scriptPath.endsWith(".mjs")) {
    return [process.execPath, scriptPath, ...args];
  }
  if (scriptPath.endsWith(".sh")) {
    return ["sh", scriptPath, ...args];
  }
  // Default: hand off to the system shell to honor a shebang.
  return ["sh", scriptPath, ...args];
}

/**
 * Run a named script declared by the skill. Rejects if the script name is not
 * declared in frontmatter or the target file is missing.
 */
export async function runScript(
  skill: Skill,
  scriptName: string,
  args: string[] = [],
): Promise<ExecutionResult> {
  const scriptPath = resolveScript(skill, scriptName);
  if (!scriptPath) {
    throw new Error(
      `skill "${skill.meta.name}" does not declare a script named "${scriptName}"`,
    );
  }
  if (!existsSync(scriptPath)) {
    throw new Error(`declared script file is missing: ${scriptPath}`);
  }

  const argv = commandFor(scriptPath, args);
  const [cmd, ...rest] = argv;

  return new Promise<ExecutionResult>((resolve, reject) => {
    // Inherit stdin so scripts that read from stdin receive any piped input,
    // while still capturing stdout/stderr for the structured result.
    const child = spawn(cmd!, rest, {
      cwd: skill.dir,
      stdio: ["inherit", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        skill: skill.meta.name,
        script: scriptName,
        command: argv.join(" "),
        exitCode: code ?? -1,
        stdout,
        stderr,
      });
    });
  });
}
