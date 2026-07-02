/**
 * Orchestrator agent — the heart of the A2A demo.
 *
 * This agent is BOTH an A2A server (it implements AgentExecutor) AND an A2A
 * client: on each task it discovers remote peer agents via their Agent Cards
 * and delegates sub-tasks to them over the wire. That agent-to-agent
 * delegation is exactly what the Agent2Agent protocol standardizes.
 */

import type { AgentCard, Message, StreamEvent, Task } from "../types.ts";
import { PROTOCOL_VERSION } from "../types.ts";
import type { AgentExecutor } from "../executor.ts";
import { status, artifact } from "../executor.ts";
import { A2AClient } from "../client.ts";
import { messageText, textPart } from "../util.ts";

export function makeOrchestratorCard(): AgentCard {
  return {
    protocolVersion: PROTOCOL_VERSION,
    name: "Orchestrator Agent",
    description:
      "Coordinates remote A2A agents: analyzes text and translates it by delegating to peer agents.",
    url: "http://127.0.0.1:0",
    version: "1.0.0",
    provider: { organization: "a2a-agent-mesh" },
    capabilities: { streaming: true, stateTransitionHistory: true },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["application/json"],
    skills: [
      {
        id: "analyze-and-translate",
        name: "Analyze & Translate",
        description:
          "Delegates to a stats agent and a translator agent, then composes the results.",
        tags: ["orchestration", "multi-agent", "a2a"],
        examples: ["artificial intelligence"],
      },
    ],
  };
}

/** Pull the final text/data out of a delegated Task's artifacts. */
function firstArtifactSummary(task: Task): string {
  const parts = task.artifacts.flatMap((a) => a.parts);
  const text = parts.find((p) => p.kind === "text");
  if (text && text.kind === "text") return text.text;
  const data = parts.find((p) => p.kind === "data");
  if (data && data.kind === "data") return JSON.stringify(data.data);
  return task.status.message ? messageText(task.status.message) : "(no result)";
}

/**
 * Build an orchestrator executor bound to a set of peer agent base URLs.
 * The peers are discovered lazily (their cards fetched) on first use.
 */
export function makeOrchestratorExecutor(peers: {
  translatorUrl: string;
  statsUrl: string;
}): AgentExecutor {
  return {
    async *execute(
      userMessage: Message,
      task: Task,
    ): AsyncGenerator<StreamEvent, void, unknown> {
      const input = messageText(userMessage);

      const translator = new A2AClient(peers.translatorUrl);
      const stats = new A2AClient(peers.statsUrl);

      yield status(task, "working", "Discovering peer agents…");
      const [tCard, sCard] = await Promise.all([
        translator.resolveCard(),
        stats.resolveCard(),
      ]);
      yield status(
        task,
        "working",
        `Delegating to "${tCard.name}" and "${sCard.name}"…`,
      );

      // Fan out to both peers concurrently — genuine agent-to-agent calls.
      const [translationTask, statsTask] = await Promise.all([
        translator.sendMessage(input, { contextId: task.contextId }),
        stats.sendMessage(input, { contextId: task.contextId }),
      ]);

      const translation = firstArtifactSummary(translationTask);
      const metrics = firstArtifactSummary(statsTask);

      const composed = {
        input,
        translation,
        stats: safeParse(metrics),
        delegatedTo: [tCard.name, sCard.name],
      };

      yield artifact(task, "composed-result", [
        { kind: "data", data: composed },
        textPart(`「${input}」 → ${translation}`),
      ]);
      yield status(
        task,
        "completed",
        `Translated to "${translation}" and analyzed via 2 delegated agents.`,
      );
    },
  };
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
