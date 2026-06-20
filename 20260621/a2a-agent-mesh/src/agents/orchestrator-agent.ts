/**
 * Orchestrator Agent — demonstrates true agent-to-agent (A2A) delegation.
 *
 * It exposes a "solve" skill, but it does NOT do arithmetic itself. Instead it
 * acts as an A2A *client* of the Math Agent: it discovers the remote agent's
 * Agent Card, checks that the remote advertises a `calculate` skill, delegates
 * the arithmetic via `message/send`, and folds the remote result back into its
 * own task artifacts. This is the core A2A pattern — agents calling agents.
 */

import { A2AClient, artifactText } from "../client.ts";
import { A2AServer, type ExecutionContext } from "../server.ts";
import type { AgentCard } from "../types.ts";

export function buildOrchestratorCard(port: number): AgentCard {
  return {
    protocolVersion: "1.0",
    name: "Orchestrator Agent",
    description:
      "Plans a request and delegates arithmetic to a downstream Math Agent via A2A.",
    url: `http://127.0.0.1:${port}/`,
    version: "1.0.0",
    capabilities: {
      streaming: true,
      pushNotifications: false,
      stateTransitionHistory: true,
    },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain"],
    skills: [
      {
        id: "solve",
        name: "Solve",
        description:
          "Solve a math word/expression request by delegating to a downstream calculator agent.",
        tags: ["orchestration", "delegation", "math"],
        examples: ["solve 12 * (3 + 4)", "what is (100 - 28) / 9"],
      },
    ],
  };
}

/**
 * Very small "intent extraction": pull the arithmetic expression out of a
 * natural-language-ish request. Real orchestrators would call an LLM here.
 */
export function extractExpression(text: string): string {
  const match = text.match(/[-+*/().\d\s]+$/);
  const candidate = (match ? match[0] : text).trim();
  return candidate.replace(/[^-+*/().\d\s]/g, "").trim();
}

function makeExecutor(mathAgentUrl: string): (ctx: ExecutionContext) => Promise<void> {
  const downstream = new A2AClient(mathAgentUrl);

  return async (ctx: ExecutionContext): Promise<void> => {
    const text = ctx.userMessage.parts
      .map((p) => (p.kind === "text" ? p.text : ""))
      .join(" ")
      .trim();

    ctx.updateStatus("working", "Discovering downstream Math Agent...");
    const card = await downstream.discover();

    const skill = card.skills.find((s) => s.id === "calculate");
    if (!skill) {
      ctx.updateStatus(
        "failed",
        `Downstream agent "${card.name}" has no 'calculate' skill; cannot delegate.`,
      );
      return;
    }

    const expression = extractExpression(text);
    ctx.updateStatus(
      "working",
      `Delegating "${expression}" to ${card.name} (skill: ${skill.id})`,
    );

    const remoteTask = await downstream.sendMessage(
      A2AClient.text(expression, ctx.task.contextId),
    );

    if (remoteTask.status.state !== "completed") {
      ctx.updateStatus(
        "failed",
        `Downstream task ended as '${remoteTask.status.state}'.`,
      );
      return;
    }

    const answer = artifactText(remoteTask).trim();
    ctx.reply(
      `Orchestrator result (via ${card.name}): ${answer}`,
      "delegated-result",
    );
    ctx.updateStatus("completed", "Delegation complete.");
  };
}

export function createOrchestratorAgent(port: number, mathAgentUrl: string): A2AServer {
  return new A2AServer(buildOrchestratorCard(port), makeExecutor(mathAgentUrl));
}
