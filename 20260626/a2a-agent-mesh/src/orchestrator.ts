import { A2AClient, artifactText, type A2AEvent } from "./a2a/index.js";
import { AgentRegistry } from "./registry.js";

export interface PipelineStep {
  /** The skill id to look up in the registry. */
  skill: string;
  /** Optional label for logging. */
  label?: string;
}

export interface StepResult {
  agent: string;
  skill: string;
  output: string;
  taskId: string;
}

/**
 * Coordinates a pipeline across discovered A2A agents. The output of each step
 * becomes the input message for the next — a classic agent-to-agent hand-off,
 * entirely over the A2A wire protocol.
 */
export class Orchestrator {
  constructor(private readonly registry: AgentRegistry) {}

  /**
   * Run `input` through each pipeline step in sequence. Uses streaming so the
   * caller can observe live progress via the optional `onEvent` hook.
   */
  async runPipeline(
    input: string,
    steps: PipelineStep[],
    onEvent?: (step: PipelineStep, event: A2AEvent) => void,
  ): Promise<StepResult[]> {
    const results: StepResult[] = [];
    let payload = input;

    for (const step of steps) {
      const agent = this.registry.bySkill(step.skill);
      if (!agent) throw new Error(`No agent advertises skill "${step.skill}"`);

      const message = A2AClient.userMessage(payload);
      const supportsStream = agent.card.capabilities.streaming;
      const task = supportsStream
        ? await this.runStreaming(agent, message, step, onEvent)
        : await agent.sendMessage({ message });

      const output = artifactText(task) || lastAgentText(task) || payload;
      results.push({
        agent: agent.card.name,
        skill: step.skill,
        output,
        taskId: task.id,
      });
      payload = output; // hand off to the next agent
    }
    return results;
  }

  private async runStreaming(
    agent: A2AClient,
    message: ReturnType<typeof A2AClient.userMessage>,
    step: PipelineStep,
    onEvent?: (step: PipelineStep, event: A2AEvent) => void,
  ) {
    let lastTaskId = "";
    for await (const event of agent.sendStreamingMessage({ message })) {
      onEvent?.(step, event);
      if (event.kind === "task") lastTaskId = event.id;
      if (event.kind === "status-update" || event.kind === "artifact-update") {
        lastTaskId = event.taskId;
      }
    }
    // Fetch the authoritative final task snapshot once the stream closes.
    return agent.getTask(lastTaskId);
  }
}

function lastAgentText(task: import("./a2a/index.js").Task): string {
  const agentMsgs = (task.history ?? []).filter((m) => m.role === "agent");
  const last = agentMsgs.at(-1);
  if (!last) return "";
  return last.parts
    .filter((p): p is { kind: "text"; text: string } => p.kind === "text")
    .map((p) => p.text)
    .join(" ");
}
