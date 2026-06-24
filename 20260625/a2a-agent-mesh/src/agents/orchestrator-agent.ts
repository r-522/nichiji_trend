/**
 * Orchestrator agent — the centerpiece of the A2A mesh.
 *
 * It is itself an A2A server (other agents/clients can delegate to it), but
 * its executor acts as an A2A *client*: on each request it
 *   1. discovers its peer agents via their Agent Cards,
 *   2. routes the request to the right skill(s) — arithmetic to the Calc
 *      agent, prose to the Text agent,
 *   3. collects the peers' artifacts and folds them into one combined result.
 *
 * This agent-discovers-and-delegates-to-agent flow is exactly what the A2A
 * protocol was designed to standardize.
 */
import { newId } from "../ids.ts";
import { A2AServer } from "../a2a-server.ts";
import type { AgentExecutor, ExecutionContext } from "../a2a-server.ts";
import { A2AClient, artifactSummary, textOfParts } from "../a2a-client.ts";
import { extractExpression } from "./calc-agent.ts";
import type { AgentCard } from "../types.ts";

export interface OrchestratorPeers {
  calcUrl: string;
  textUrl: string;
}

export function orchestratorCard(url: string): AgentCard {
  return {
    protocolVersion: "0.3.0",
    name: "Orchestrator Agent",
    description:
      "Routes a request across specialist agents (calc, text) via A2A and merges their results.",
    url,
    preferredTransport: "JSONRPC",
    version: "1.0.0",
    capabilities: { streaming: true, stateTransitionHistory: true },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain", "application/json"],
    provider: { organization: "a2a-agent-mesh" },
    skills: [
      {
        id: "assist",
        name: "assist",
        description:
          "Answer a mixed request by delegating math and text-analysis sub-tasks to peer agents.",
        tags: ["orchestration", "routing", "multi-agent"],
        examples: [
          "What is 12 * (3 + 4)?",
          "Analyze this sentence and also compute 100 / 8.",
        ],
      },
    ],
  };
}

export function buildOrchestratorServer(
  url: string,
  peers: OrchestratorPeers,
): A2AServer {
  const executor: AgentExecutor = async function* (ctx: ExecutionContext) {
    const input = textOfParts(ctx.message.parts).trim();
    const contextId = ctx.contextId;

    yield { kind: "status", state: "working", text: "discovering peer agents" };
    const [calc, text] = await Promise.all([
      A2AClient.discover(peers.calcUrl),
      A2AClient.discover(peers.textUrl),
    ]);

    const expr = extractExpression(input);
    const delegations: string[] = [];

    // --- Delegate arithmetic to the Calc agent, if present. ---
    let calcLine: string | undefined;
    if (expr) {
      yield {
        kind: "status",
        state: "working",
        text: `delegating "${expr}" to ${calc.card.name}`,
      };
      const calcTask = await calc.sendText(expr, contextId);
      calcLine = artifactSummary(calcTask).split("\n")[0] || "(no result)";
      delegations.push(`${calc.card.name}: ${calcLine}`);
    }

    // --- Always send the prose to the Text agent for analysis. ---
    yield {
      kind: "status",
      state: "working",
      text: `delegating text analysis to ${text.card.name}`,
    };
    const textTask = await text.sendText(input, contextId);
    const textLine = artifactSummary(textTask).split("\n")[0] || "(no result)";
    delegations.push(`${text.card.name}: ${textLine}`);

    // --- Merge peer artifacts into a single combined artifact. ---
    const combined = delegations.join("\n");
    yield {
      kind: "artifact",
      artifact: {
        artifactId: newId("art"),
        name: "orchestrated-result",
        description: "Merged results from delegated A2A sub-tasks.",
        parts: [
          { kind: "text", text: combined },
          {
            kind: "data",
            data: {
              request: input,
              routedTo: delegations.length,
              calc: calcLine ?? null,
              text: textLine,
            },
          },
        ],
      },
    };
    yield {
      kind: "status",
      state: "completed",
      text: `merged results from ${delegations.length} agent(s)`,
    };
  };

  return new A2AServer(orchestratorCard(url), executor);
}
