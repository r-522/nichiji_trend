/**
 * End-to-end A2A demo — runs fully in one process, no external services.
 *
 *   1. Boots three A2A servers (translator, stats, orchestrator).
 *   2. A client discovers the orchestrator's Agent Card.
 *   3. The client streams a task to the orchestrator.
 *   4. The orchestrator, acting as an A2A client itself, delegates to the
 *      translator and stats agents and composes their results.
 *
 * Run:  node src/examples/demo.ts
 */

import { A2AServer } from "../server.ts";
import { A2AClient } from "../client.ts";
import { translatorCard, translatorExecutor } from "../agents/translatorAgent.ts";
import { statsCard, statsExecutor } from "../agents/statsAgent.ts";
import {
  makeOrchestratorCard,
  makeOrchestratorExecutor,
} from "../agents/orchestratorAgent.ts";

function line() {
  console.log("─".repeat(64));
}

async function main() {
  // 1. Leaf agents.
  const translator = new A2AServer({
    card: { ...translatorCard },
    executor: translatorExecutor,
  });
  const stats = new A2AServer({ card: { ...statsCard }, executor: statsExecutor });
  const translatorUrl = await translator.listen();
  const statsUrl = await stats.listen();
  console.log(`🈁 Translator agent : ${translatorUrl}`);
  console.log(`📊 Stats agent      : ${statsUrl}`);

  // 2. Orchestrator agent wired to the two leaf agents.
  const orchestrator = new A2AServer({
    card: makeOrchestratorCard(),
    executor: makeOrchestratorExecutor({ translatorUrl, statsUrl }),
  });
  const orchestratorUrl = await orchestrator.listen();
  console.log(`🧭 Orchestrator     : ${orchestratorUrl}`);
  line();

  // 3. Client-side discovery via the well-known Agent Card.
  const client = new A2AClient(orchestratorUrl);
  const card = await client.resolveCard();
  console.log(`Discovered agent: ${card.name} (A2A ${card.protocolVersion})`);
  console.log(`Skills: ${card.skills.map((s) => s.id).join(", ")}`);
  line();

  // 4. Stream a task and print every protocol event as it arrives.
  const input = "artificial intelligence";
  console.log(`▶ Sending task: "${input}"\n`);
  let finalTaskId = "";
  for await (const event of client.streamMessage(input)) {
    if (event.kind === "task") {
      finalTaskId = event.id;
      console.log(`  · task created  [${event.status.state}] id=${event.id}`);
    } else if (event.kind === "status-update") {
      const note = event.status.message
        ? " — " + event.status.message.parts.map((p) => (p.kind === "text" ? p.text : "")).join("")
        : "";
      console.log(`  · status        [${event.status.state}]${note}`);
    } else if (event.kind === "artifact-update") {
      console.log(`  · artifact      "${event.artifact.name}"`);
      for (const p of event.artifact.parts) {
        if (p.kind === "text") console.log(`      text: ${p.text}`);
        if (p.kind === "data") console.log(`      data: ${JSON.stringify(p.data)}`);
      }
    }
  }
  line();

  // 5. Fetch the final task snapshot via tasks/get to prove state was stored.
  const snapshot = await client.getTask(finalTaskId);
  console.log(`Final task state : ${snapshot.status.state}`);
  console.log(`History messages : ${snapshot.history.length}`);
  console.log(`Artifacts        : ${snapshot.artifacts.length}`);

  await Promise.all([translator.close(), stats.close(), orchestrator.close()]);
  console.log("\n✅ Demo complete — servers closed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
