/**
 * End-to-end demo of the A2A mesh.
 *
 * Boots four agents on loopback ports (calc, text-stats, transform and an
 * orchestrator that knows the other three), then drives the orchestrator the
 * way a remote client would: pure HTTP + JSON-RPC, no shared in-process state.
 */

import { A2AClient, artifactText } from "./client.js";
import { createCalcAgent } from "./agents/calc-agent.js";
import { createTextStatsAgent } from "./agents/textstats-agent.js";
import { createTransformAgent } from "./agents/transform-agent.js";
import { createOrchestratorAgent } from "./orchestrator.js";

async function main(): Promise<void> {
  // 1. Stand up the specialist agents.
  const calc = createCalcAgent();
  const stats = createTextStatsAgent();
  const transform = createTransformAgent();
  const calcPort = await calc.listen();
  const statsPort = await stats.listen();
  const transformPort = await transform.listen();

  const peerUrls = [
    `http://127.0.0.1:${calcPort}/`,
    `http://127.0.0.1:${statsPort}/`,
    `http://127.0.0.1:${transformPort}/`,
  ];

  // 2. Stand up the orchestrator, pointing it at the peers.
  const orchestrator = createOrchestratorAgent(peerUrls);
  const orchPort = await orchestrator.listen();
  console.log(`\nMesh online:`);
  console.log(`  calc        → ${peerUrls[0]}`);
  console.log(`  text-stats  → ${peerUrls[1]}`);
  console.log(`  transform   → ${peerUrls[2]}`);
  console.log(`  orchestrator→ http://127.0.0.1:${orchPort}/\n`);

  // 3. Act as an external client of the orchestrator.
  const client = await A2AClient.discover(`http://127.0.0.1:${orchPort}/`);
  console.log(`Discovered "${client.card.name}" — skills: ${client.card.skills
    .map((s) => s.id)
    .join(", ")}\n`);

  const requests = [
    "(2 + 3) * 4 - 10 / 2",
    "the quick brown fox jumps over the lazy dog. the dog sleeps.",
  ];

  for (const req of requests) {
    const task = await client.sendMessage(A2AClient.textMessage(req));
    console.log(`> ${req}`);
    console.log(`  status: ${task.status.state}`);
    console.log(`  ${artifactText(task).replace(/\n/g, "\n  ")}\n`);
  }

  // 4. Tear everything down.
  await Promise.all([
    calc.close(),
    stats.close(),
    transform.close(),
    orchestrator.close(),
  ]);
  console.log("Mesh shut down.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
