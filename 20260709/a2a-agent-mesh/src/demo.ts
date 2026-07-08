/**
 * End-to-end demo of an A2A agent mesh.
 *
 *   client ──▶ Orchestrator Agent ──▶ Math Agent
 *                                 ├──▶ Translate Agent
 *                                 └──▶ Summarize Agent
 *
 * Every hop is a real A2A JSON-RPC call over HTTP with Agent Card discovery.
 * Run:  node --experimental-strip-types src/demo.ts
 */
import { A2AServer } from "./server.ts";
import { A2AClient } from "./client.ts";
import { mathAgentCard, mathExecutor } from "./agents/mathAgent.ts";
import { translateAgentCard, translateExecutor } from "./agents/translateAgent.ts";
import { summarizeAgentCard, summarizeExecutor } from "./agents/summarizeAgent.ts";
import { OrchestratorExecutor, makeOrchestratorCard } from "./agents/orchestratorAgent.ts";
import { messageText } from "./parts.ts";

function banner(title: string): void {
  console.log("\n" + "─".repeat(64) + "\n " + title + "\n" + "─".repeat(64));
}

async function main(): Promise<void> {
  // 1. Boot the three specialist agents on OS-assigned ports.
  const specialists = [
    new A2AServer(mathAgentCard, mathExecutor),
    new A2AServer(translateAgentCard, translateExecutor),
    new A2AServer(summarizeAgentCard, summarizeExecutor),
  ];
  const ports = await Promise.all(specialists.map((s) => s.start()));

  banner("Agent discovery (/.well-known/agent-card.json)");
  const clients = await Promise.all(
    ports.map((p) => A2AClient.fromBaseUrl(`http://127.0.0.1:${p}`)),
  );
  for (const c of clients) {
    console.log(`  • ${c.card.name.padEnd(18)} skills=[${c.card.skills.map((s) => s.id).join(", ")}]  ${c.card.url}`);
  }

  // 2. Boot the orchestrator; it is a client of the specialists AND a server.
  const orchestrator = new OrchestratorExecutor(clients);
  const orchServer = new A2AServer(makeOrchestratorCard(orchestrator.routableSkills), orchestrator);
  const orchPort = await orchServer.start();
  const orchClient = await A2AClient.fromBaseUrl(`http://127.0.0.1:${orchPort}`);

  // 3. A user hands a compound, multi-skill request to the orchestrator only.
  banner("Compound request → Orchestrator (delegates over A2A)");
  const request = [
    "math: (2 + 3) * 4 ^ 2",
    "translate: hello world the future of agents",
    "summarize: The A2A protocol lets independent agents talk. It reached v1.0 in 2026. " +
      "Vendors from Google to AWS now ship A2A support. Interoperability is the goal. " +
      "Agents discover each other via Agent Cards and delegate work using JSON-RPC.",
  ].join("\n");
  console.log("Request:\n  " + request.replace(/\n/g, "\n  "));

  const task = await orchClient.sendText(request);
  console.log(`\nTask ${task.id} → state='${task.status.state}'`);
  console.log("Status note:", task.status.message ? messageText(task.status.message) : "(none)");

  banner("Aggregated artifacts");
  for (const artifact of task.artifacts ?? []) {
    const text = artifact.parts.find((p) => p.kind === "text");
    console.log(`  [${artifact.name}] ${text && "text" in text ? text.text.replace(/\n/g, " ") : ""}`);
  }

  // 4. Demonstrate tasks/get round-trip against the orchestrator.
  banner("tasks/get round-trip");
  const fetched = await orchClient.getTask(task.id, 5);
  console.log(`  fetched task ${fetched.id}, history length=${fetched.history?.length ?? 0}`);

  await Promise.all([orchServer.stop(), ...specialists.map((s) => s.stop())]);
  banner("Demo complete — all agents stopped.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
