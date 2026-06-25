/**
 * End-to-end A2A demo.
 *
 * 1. Boots two independent A2A agent servers (keyword + summary) on localhost.
 * 2. An orchestrator discovers them purely via their Agent Cards.
 * 3. A document is piped agent-to-agent: summarize → extract keywords.
 *
 * Run:  npm run demo
 */
import { A2AServer, type A2AEvent } from "./a2a/index.js";
import { KeywordAgent } from "./agents/keywordAgent.js";
import { SummaryAgent } from "./agents/summaryAgent.js";
import { AgentRegistry } from "./registry.js";
import { Orchestrator, type PipelineStep } from "./orchestrator.js";

const DOCUMENT = `
The Agent2Agent protocol, known as A2A, is rapidly becoming the coordination
standard for autonomous AI agents in 2026. While the Model Context Protocol
connects a single agent to its tools, A2A defines how independent agents from
different vendors discover each other, delegate tasks, and exchange structured
results over JSON-RPC. Each agent publishes a machine-readable Agent Card that
describes its skills, capabilities, and authentication requirements. Tasks move
through a clear lifecycle of submitted, working, and completed states, and the
protocol bakes in streaming and webhook notifications from day one. Governance
of A2A now sits under the Linux Foundation, giving the standard vendor-neutral
credibility as the agent ecosystem matures from experiments into production.
`.trim();

async function main(): Promise<void> {
  // --- Boot two agents on ephemeral ports (cards self-rewrite their URL) ---
  const summaryServer = new A2AServer({
    card: SummaryAgent.card(""),
    executor: new SummaryAgent(),
  });
  const keywordServer = new A2AServer({
    card: KeywordAgent.card(""),
    executor: new KeywordAgent(),
  });
  await Promise.all([summaryServer.listen(0), keywordServer.listen(0)]);
  const summaryUrl = summaryServer.agentCard().url;
  const keywordUrl = keywordServer.agentCard().url;

  // --- Discovery -----------------------------------------------------------
  const registry = new AgentRegistry();
  await registry.register(summaryUrl, keywordUrl);
  console.log("Discovered agents via Agent Cards:");
  console.log(registry.describe());
  console.log();

  // --- Coordinate a pipeline ----------------------------------------------
  const orchestrator = new Orchestrator(registry);
  const steps: PipelineStep[] = [
    { skill: "summarize", label: "Summarize" },
    { skill: "extract-keywords", label: "Keywords" },
  ];

  const onEvent = (step: PipelineStep, event: A2AEvent) => {
    if (event.kind === "status-update" && event.status.state === "working") {
      const note = event.status.message?.parts[0];
      const text = note && note.kind === "text" ? note.text : "";
      console.log(`  [${step.label}] working — ${text}`);
    }
    if (event.kind === "artifact-update") {
      console.log(`  [${step.label}] artifact "${event.artifact.name}" produced`);
    }
  };

  console.log("Input document:\n" + indent(DOCUMENT) + "\n");
  const results = await orchestrator.runPipeline(DOCUMENT, steps, onEvent);

  console.log("\nPipeline results (agent-to-agent hand-off):");
  for (const r of results) {
    console.log(`\n▸ ${r.agent}  (skill: ${r.skill}, task: ${r.taskId.slice(0, 8)})`);
    console.log(indent(r.output));
  }

  await Promise.all([summaryServer.close(), keywordServer.close()]);
  console.log("\nDone. Servers shut down.");
}

function indent(text: string): string {
  return text
    .split("\n")
    .map((l) => "    " + l)
    .join("\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
