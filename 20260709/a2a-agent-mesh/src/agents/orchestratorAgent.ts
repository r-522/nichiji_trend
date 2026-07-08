import type { AgentCard, Artifact, TextPart } from "../types.ts";
import type { AgentExecutor, RequestContext } from "../executor.ts";
import { A2AClient } from "../client.ts";
import { messageText, textPart, dataPart } from "../parts.ts";

interface Step {
  skill: string;
  input: string;
}

/** Pull the first TextPart out of the last artifact a downstream task produced. */
function firstText(artifacts: Artifact[] | undefined): string {
  const parts = artifacts?.flatMap((a) => a.parts) ?? [];
  const text = parts.find((p): p is TextPart => p.kind === "text");
  return text?.text ?? "";
}

/**
 * Coordinator agent. It is discovered like any other A2A agent, but instead of
 * doing the work itself it routes each requested sub-skill to a specialist
 * agent over A2A (via A2AClient) and aggregates the artifacts — the canonical
 * "agents delegating to agents" pattern the protocol exists to enable.
 */
export class OrchestratorExecutor implements AgentExecutor {
  /** Maps a skill id -> the client able to perform it. */
  private readonly bySkill = new Map<string, A2AClient>();

  constructor(clients: A2AClient[]) {
    // Index each downstream agent by its skill ids AND its skill tags, so a
    // request can name a skill either way (e.g. "arithmetic" or "math"). Ids
    // win over tags on collision.
    for (const client of clients) {
      for (const skill of client.card.skills) {
        this.bySkill.set(skill.id, client);
        for (const tag of skill.tags) if (!this.bySkill.has(tag)) this.bySkill.set(tag, client);
      }
    }
  }

  /** Primary skill ids this orchestrator can route to (for its Agent Card). */
  get routableSkills(): string[] {
    return [...new Set([...this.bySkill.values()].flatMap((c) => c.card.skills.map((s) => s.id)))];
  }

  /** Parse either a `{steps:[...]}` DataPart or a `skill: input` line DSL. */
  private parseSteps(ctx: RequestContext): Step[] {
    for (const part of ctx.message.parts) {
      if (part.kind === "data" && Array.isArray((part.data as { steps?: unknown }).steps)) {
        return (part.data as { steps: Step[] }).steps;
      }
    }
    const steps: Step[] = [];
    for (const line of messageText(ctx.message).split("\n")) {
      const m = line.match(/^\s*([a-zA-Z][\w-]*)\s*:\s*(.+)$/);
      if (m) steps.push({ skill: m[1].trim(), input: m[2].trim() });
    }
    return steps;
  }

  async execute(ctx: RequestContext): Promise<void> {
    const steps = this.parseSteps(ctx);
    if (steps.length === 0) {
      ctx.updater.fail("No routable steps found. Use 'skill: input' lines or a steps DataPart.");
      return;
    }

    const results: Array<{ skill: string; input: string; output: string; agent: string }> = [];
    for (const step of steps) {
      const client = this.bySkill.get(step.skill);
      if (!client) {
        ctx.updater.fail(`No downstream agent advertises skill '${step.skill}'.`);
        return;
      }
      // Delegate over A2A and wait for the specialist's terminal task.
      const task = await client.sendText(step.input, { contextId: ctx.task.contextId });
      if (task.status.state !== "completed") {
        const reason = task.status.message ? messageText(task.status.message) : task.status.state;
        ctx.updater.fail(`Delegated '${step.skill}' did not complete: ${reason}`);
        return;
      }
      const output = firstText(task.artifacts);
      results.push({ skill: step.skill, input: step.input, output, agent: client.card.name });
      ctx.updater.addArtifact(
        [textPart(output), dataPart({ ...step, output, delegatedTo: client.card.name })],
        `step-${step.skill}`,
        `Result of delegating '${step.skill}' to ${client.card.name}`,
      );
    }

    const digest = results.map((r) => `${r.skill} → ${r.output}  [via ${r.agent}]`).join("\n");
    ctx.updater.addArtifact([textPart(digest), dataPart({ results })], "orchestration-digest");
    ctx.updater.complete(`Orchestrated ${results.length} delegated step(s).`);
  }
}

export function makeOrchestratorCard(routableSkills: string[]): AgentCard {
  return {
    protocolVersion: "0.3.0",
    name: "Orchestrator Agent",
    description: "Routes multi-skill requests to specialist agents over A2A and aggregates results.",
    url: "http://127.0.0.1:0/",
    version: "1.0.0",
    provider: { organization: "a2a-agent-mesh" },
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json"],
    skills: [
      {
        id: "orchestrate",
        name: "Multi-Agent Orchestration",
        description: `Delegate sub-tasks to specialist agents. Routable skills: ${routableSkills.join(", ")}.`,
        tags: ["orchestration", "routing", "multi-agent"],
        examples: ["math: 2 + 3 * 4\ntranslate: hello world"],
      },
    ],
  };
}
