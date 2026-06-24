/**
 * End-to-end demo of the A2A agent mesh.
 *
 * Boots three A2A servers on ephemeral ports — Calc, Text and Orchestrator —
 * then plays a client against the Orchestrator. The Orchestrator discovers
 * the other two via their Agent Cards and delegates sub-tasks to them over
 * A2A, proving the full discover → delegate → stream → aggregate loop.
 *
 * Run:  node src/demo.ts        (Node 22.18+/24, native TS stripping)
 *   or: npx tsx src/demo.ts
 */
import { buildCalcServer } from "./agents/calc-agent.ts";
import { buildTextServer } from "./agents/text-agent.ts";
import { buildOrchestratorServer } from "./agents/orchestrator-agent.ts";
import { A2AClient, artifactSummary, isStatusUpdate } from "./a2a-client.ts";
import type { StreamEvent } from "./types.ts";

function line(): void {
  console.log("─".repeat(64));
}

async function main(): Promise<void> {
  // 1. Boot the worker agents on ephemeral ports.
  const calc = buildCalcServer("http://127.0.0.1:0");
  const text = buildTextServer("http://127.0.0.1:0");
  const calcPort = await calc.listen(0);
  const textPort = await text.listen(0);
  const calcUrl = `http://127.0.0.1:${calcPort}`;
  const textUrl = `http://127.0.0.1:${textPort}`;

  // 2. Boot the orchestrator, wired to its peers.
  const orch = buildOrchestratorServer(`http://127.0.0.1:0`, {
    calcUrl,
    textUrl,
  });
  const orchPort = await orch.listen(0);
  const orchUrl = `http://127.0.0.1:${orchPort}`;

  console.log("A2A agent mesh online:");
  console.log(`  Calc Agent         ${calcUrl}`);
  console.log(`  Text Agent         ${textUrl}`);
  console.log(`  Orchestrator Agent ${orchUrl}`);
  line();

  // 3. Discover the orchestrator the way any A2A client would.
  const client = await A2AClient.discover(orchUrl);
  console.log(`Discovered: ${client.card.name} — "${client.card.description}"`);
  console.log(`Skills: ${client.card.skills.map((s) => s.id).join(", ")}`);
  line();

  // 4. Blocking call (message/send): a mixed math + text request.
  const prompt =
    "Please analyze this short note and also compute 12 * (3 + 4) - 5 for me.";
  console.log(`Client → Orchestrator (message/send):\n  "${prompt}"\n`);
  const task = await client.sendText(prompt);
  console.log(`Task ${task.id} finished with state: ${task.status.state}`);
  console.log("Merged artifact:");
  for (const l of artifactSummary(task).split("\n")) console.log(`  ${l}`);
  line();

  // 5. Streaming call (message/stream): watch status events arrive live.
  console.log("Client → Orchestrator (message/stream): live event feed");
  const streamPrompt = "Compute 2 ^ 10 and analyze the meaning of life briefly.";
  for await (const ev of client.streamText(streamPrompt) as AsyncGenerator<StreamEvent>) {
    if (isStatusUpdate(ev)) {
      const note = ev.status.message
        ? `: ${ev.status.message.parts.map((p) => (p.kind === "text" ? p.text : "")).join("")}`
        : "";
      console.log(`  [${ev.status.state}]${note}${ev.final ? "  (final)" : ""}`);
    } else if ("kind" in ev && ev.kind === "artifact-update") {
      const txt = ev.artifact.parts
        .map((p) => (p.kind === "text" ? p.text : ""))
        .join("");
      console.log(`  «artifact ${ev.artifact.name}» ${txt.split("\n").join(" | ")}`);
    }
  }
  line();

  console.log("Demo complete. Shutting down mesh.");
  await Promise.all([calc.close(), text.close(), orch.close()]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
