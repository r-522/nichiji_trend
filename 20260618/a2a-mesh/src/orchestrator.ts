/**
 * Orchestrator agent — the heart of the A2A demo.
 *
 * It is itself an A2A agent (it serves an Agent Card and a JSON-RPC endpoint),
 * but its handler acts as a *client* of other agents: it discovers peers by
 * fetching their Agent Cards, inspects the skill tags they advertise, then
 * delegates sub-tasks via `message/send`. This is agent-to-agent collaboration
 * with no shared code path between the agents — only the protocol.
 *
 * Routing policy:
 *   - If the request looks like arithmetic → delegate to a peer tagged
 *     "math"/"compute" and return its result.
 *   - Otherwise → fan out to peers tagged "transform" and "analyze" in
 *     parallel and aggregate their artifacts into one response.
 */

import { A2AClient, artifactData, artifactText } from "./client.js";
import { A2AServer, HandlerResult } from "./server.js";
import { AgentCard, Message } from "./types.js";

export const orchestratorCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "orchestrator-agent",
  description:
    "Coordinates a mesh of A2A agents: discovers peers, routes work by skill, aggregates results.",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text"],
  defaultOutputModes: ["text", "data"],
  skills: [
    {
      id: "coordinate",
      name: "Coordinate agents",
      description: "Decomposes a request and delegates it to specialist A2A agents.",
      tags: ["orchestrate", "route"],
      examples: ["(2 + 3) * 4", "Analyze this sentence and shout it back."],
    },
  ],
};

const ARITHMETIC_RE = /^[\s\d.+\-*/()]+$/;

export function createOrchestratorAgent(peerUrls: string[]): A2AServer {
  // Peers are discovered lazily on first request, then cached.
  let peers: A2AClient[] | null = null;

  async function ensurePeers(): Promise<A2AClient[]> {
    if (!peers) {
      peers = await Promise.all(peerUrls.map((url) => A2AClient.discover(url)));
    }
    return peers;
  }

  function findPeer(clients: A2AClient[], ...tags: string[]): A2AClient | undefined {
    return clients.find((c) => c.hasSkillWithTags(...tags));
  }

  async function handle(message: Message): Promise<HandlerResult> {
    const text = message.parts
      .map((p) => (p.kind === "text" ? p.text : ""))
      .join(" ")
      .trim();
    const clients = await ensurePeers();

    // -- arithmetic branch --------------------------------------------------
    if (ARITHMETIC_RE.test(text) && /\d/.test(text)) {
      const calc = findPeer(clients, "math");
      if (!calc) throw new Error("no math-capable peer discovered");
      const task = await calc.sendMessage(A2AClient.textMessage(text));
      const data = artifactData(task);
      return {
        artifactName: "orchestrated-result",
        parts: [
          { kind: "text", text: `Routed to ${calc.card.name}: ${artifactText(task)}` },
          { kind: "data", data: { route: "math", delegate: calc.card.name, ...data } },
        ],
      };
    }

    // -- fan-out branch -----------------------------------------------------
    const analyzer = findPeer(clients, "analyze");
    const transformer = findPeer(clients, "transform");
    if (!analyzer && !transformer) {
      throw new Error("no analyze/transform peers discovered");
    }

    const jobs: Array<Promise<{ agent: string; text: string; data?: Record<string, unknown> }>> = [];
    if (analyzer) {
      jobs.push(
        analyzer.sendMessage(A2AClient.textMessage(text)).then((t) => ({
          agent: analyzer.card.name,
          text: artifactText(t),
          data: artifactData(t),
        })),
      );
    }
    if (transformer) {
      jobs.push(
        transformer.sendMessage(A2AClient.textMessage(text)).then((t) => ({
          agent: transformer.card.name,
          text: artifactText(t),
          data: artifactData(t),
        })),
      );
    }

    const results = await Promise.all(jobs);
    const lines = results.map((r) => `- ${r.agent}: ${r.text}`);
    return {
      artifactName: "orchestrated-result",
      parts: [
        { kind: "text", text: `Fan-out to ${results.length} agents:\n${lines.join("\n")}` },
        {
          kind: "data",
          data: {
            route: "fan-out",
            delegates: results.map((r) => ({ agent: r.agent, data: r.data })),
          },
        },
      ],
    };
  }

  return new A2AServer(structuredClone(orchestratorCard), handle);
}
