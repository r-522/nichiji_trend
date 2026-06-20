/**
 * End-to-end A2A demo.
 *
 * Spins up two real HTTP A2A agents on localhost:
 *   - Math Agent          (port 4001) — the leaf "calculate" agent
 *   - Orchestrator Agent  (port 4002) — delegates to the Math Agent over A2A
 *
 * Then a client:
 *   1. discovers both Agent Cards,
 *   2. calls the Math Agent directly with streaming (message/stream),
 *   3. calls the Orchestrator (which itself calls the Math Agent — agent2agent),
 *   4. exercises tasks/get and tasks/cancel.
 */

import { A2AClient, artifactText } from "../src/client.ts";
import { createMathAgent } from "../src/agents/math-agent.ts";
import { createOrchestratorAgent } from "../src/agents/orchestrator-agent.ts";

const MATH_PORT = 4001;
const ORCH_PORT = 4002;
const MATH_URL = `http://127.0.0.1:${MATH_PORT}`;
const ORCH_URL = `http://127.0.0.1:${ORCH_PORT}`;

function hr(title: string): void {
  console.log(`\n${"=".repeat(60)}\n${title}\n${"=".repeat(60)}`);
}

async function main(): Promise<void> {
  const mathAgent = createMathAgent();
  const orchestrator = createOrchestratorAgent(ORCH_PORT, MATH_URL);

  await mathAgent.listen(MATH_PORT);
  await orchestrator.listen(ORCH_PORT);
  console.log(`Math Agent listening on ${MATH_URL}`);
  console.log(`Orchestrator Agent listening on ${ORCH_URL}`);

  try {
    // --- 1. Discovery ----------------------------------------------------
    hr("1. Agent Card discovery (/.well-known/agent-card.json)");
    const mathClient = new A2AClient(MATH_URL);
    const orchClient = new A2AClient(ORCH_URL);
    const mathCard = await mathClient.discover();
    const orchCard = await orchClient.discover();
    console.log(`Discovered: ${mathCard.name} -> skills: ${mathCard.skills.map((s) => s.id).join(", ")}`);
    console.log(`Discovered: ${orchCard.name} -> skills: ${orchCard.skills.map((s) => s.id).join(", ")}`);

    // --- 2. Direct streaming call to the Math Agent ----------------------
    hr("2. Direct call to Math Agent via message/stream (SSE)");
    let mathTaskId = "";
    for await (const event of mathClient.streamMessage(A2AClient.text("12 * (3 + 4)"))) {
      if (event.kind === "task") {
        mathTaskId = event.id;
        console.log(`  [task]     created id=${event.id.slice(0, 8)} state=${event.status.state}`);
      } else if (event.kind === "status-update") {
        const note = event.status.message?.parts.find((p) => p.kind === "text");
        console.log(`  [status]   ${event.status.state}${note ? ` — ${(note as { text: string }).text}` : ""}`);
      } else if (event.kind === "artifact-update") {
        const txt = event.artifact.parts.find((p) => p.kind === "text");
        console.log(`  [artifact] ${(txt as { text: string } | undefined)?.text ?? ""}`);
      }
    }

    // --- 3. tasks/get on the completed math task -------------------------
    hr("3. tasks/get");
    const fetched = await mathClient.getTask(mathTaskId);
    console.log(`  Task ${fetched.id.slice(0, 8)} final state: ${fetched.status.state}`);
    console.log(`  Artifacts: ${artifactText(fetched)}`);

    // --- 4. Agent-to-agent delegation via the Orchestrator ---------------
    hr("4. Agent-to-agent delegation (Orchestrator -> Math Agent)");
    const delegated = await orchClient.sendMessage(
      A2AClient.text("what is (100 - 28) / 9"),
    );
    console.log(`  Orchestrator task state: ${delegated.status.state}`);
    console.log(`  Result: ${artifactText(delegated)}`);
    console.log("  History (status notes):");
    for (const m of delegated.history) {
      if (m.role === "agent") {
        const t = m.parts.find((p) => p.kind === "text");
        if (t) console.log(`    - ${(t as { text: string }).text}`);
      }
    }

    // --- 5. Error path: invalid expression -------------------------------
    hr("5. Error handling (invalid expression -> failed)");
    const bad = await mathClient.sendMessage(A2AClient.text("3 +* 4"));
    console.log(`  state: ${bad.status.state}`);
    const note = bad.status.message?.parts.find((p) => p.kind === "text");
    console.log(`  message: ${(note as { text: string } | undefined)?.text ?? ""}`);

    hr("Demo complete ✅");
  } finally {
    await mathAgent.close();
    await orchestrator.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
