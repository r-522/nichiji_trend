/**
 * cli.ts — interactive demo of the AI Agent Memory Engine.
 *
 * Run:
 *   node --experimental-strip-types src/cli.ts demo      # full walkthrough
 *   node --experimental-strip-types src/cli.ts query "..."  # ad-hoc query
 *
 * On Node >= 22.18 the flag is optional: `node src/cli.ts demo`.
 */

import { MemoryEngine, type RetrievalHit } from "./index.ts";

const C = {
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
};

function seed(engine: MemoryEngine): void {
  const facts: Array<[string, string, string[]]> = [
    ["user.name", "The user's name is Kenji and they prefer to be called Ken.", ["profile"]],
    ["user.stack", "Ken builds AI agents in TypeScript on Node.js and deploys to Cloudflare Workers.", ["profile", "stack"]],
    ["user.editor", "Ken uses Neovim with the LSP set up for TypeScript.", ["profile"]],
    ["proj.memory", "Project agent-memory-engine implements hybrid retrieval with BM25 and vector search.", ["project"]],
    ["proj.deploy", "Deployment of the memory service failed because the WASI 0.2 component target was missing.", ["project", "incident"]],
    ["pref.style", "Ken dislikes verbose comments and prefers small pure functions.", ["preference"]],
    ["fact.mcp", "The MCP 2026-07-28 spec release candidate makes the protocol stateless at the transport layer.", ["knowledge"]],
    ["fact.rrf", "Reciprocal Rank Fusion with k=60 is the default for fusing BM25 and dense rankings.", ["knowledge"]],
  ];
  for (const [key, content, tags] of facts) {
    engine.write(key, content, { node: "agent-A", tags });
  }
}

function printHits(query: string, hits: RetrievalHit[]): void {
  console.log(`\n${C.bold("query:")} ${C.cyan(query)}`);
  if (hits.length === 0) {
    console.log(C.dim("  (no memories matched)"));
    return;
  }
  hits.forEach((h, i) => {
    const sig = Object.entries(h.signals)
      .map(([name, s]) => `${name}#${s.rank}`)
      .join(" ");
    console.log(
      `  ${C.green(String(i + 1))}. [${h.record.key}] ${C.dim("score=" + h.score.toFixed(4))} ${C.dim("(" + sig + ")")}`,
    );
    console.log(`     ${h.record.content}`);
  });
}

function demo(): void {
  const engine = new MemoryEngine();
  seed(engine);
  console.log(C.bold(`\n=== AI Agent Memory Engine — demo ===`));
  console.log(C.dim(`seeded ${engine.size} memories\n`));

  console.log(C.bold("1) Hybrid retrieval (dense + BM25 + entity, fused with RRF)"));
  printHits("what language and platform does Ken use?", engine.retrieve("what language and platform does Ken use?", { topK: 3 }));
  printHits("why did the deploy fail?", engine.retrieve("why did the deploy fail?", { topK: 3 }));
  printHits("how should I fuse BM25 and vector scores?", engine.retrieve("how should I fuse BM25 and vector scores?", { topK: 3 }));

  console.log(`\n${C.bold("2) Temporal invalidation")} ${C.dim("(stale facts leave retrieval, stay in history)")}`);
  console.log(C.dim("   Ken switched editors — invalidate the old fact and write the new one."));
  engine.invalidate("user.editor", "Ken switched editors");
  engine.write("user.editor", "Ken now uses Zed with its agentic edit mode for TypeScript.", { node: "agent-A", tags: ["profile"] });
  printHits("which editor does Ken use?", engine.retrieve("which editor does Ken use?", { topK: 2 }));

  console.log(`\n${C.bold("3) Vector-clock conflict resolution")} ${C.dim("(two offline replicas reconnect)")}`);
  const base = engine.get("user.stack")!.clock;
  console.log(C.dim(`   Replicas B and C both branched from observed clock ${JSON.stringify(base)}.`));
  console.log(C.dim(`   Meanwhile agent-A edited the record, so both replicas are now stale.`));
  engine.write("user.stack", "Ken builds agents in TypeScript on Node.js and Cloudflare Workers (synced).", { node: "agent-A" });

  const outc = (o: string) => (o === "lost-conflict" ? C.red(o) : C.green(o));
  // replica-B's edit happened at t=50, replica-C's at t=40 (C is older, arrives later).
  const rB = engine.write("user.stack", "Ken is trialling Bun for the agent runtime.", { node: "replica-B", observed: base, originTime: 50 });
  console.log(`   replica-B (t=50): ${outc(rB.outcome)} — ${C.dim(rB.note)}`);
  const rC = engine.write("user.stack", "Ken switched the runtime to Deno.", { node: "replica-C", observed: base, originTime: 40 });
  console.log(`   replica-C (t=40): ${outc(rC.outcome)} — ${C.dim(rC.note)}`);
  console.log(`   ${C.bold("winner:")} ${engine.get("user.stack")!.content}`);
  console.log(`   ${C.dim("clock is now " + JSON.stringify(engine.get("user.stack")!.clock))}`);

  console.log(`\n${C.dim(`history holds ${engine.history.length} superseded/rejected versions (audit trail).`)}`);
  console.log(C.bold("\n=== end ===\n"));
}

function main(): void {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "query") {
    const engine = new MemoryEngine();
    seed(engine);
    const q = rest.join(" ").trim();
    if (!q) {
      console.error("usage: cli.ts query \"your question\"");
      process.exit(1);
    }
    printHits(q, engine.retrieve(q, { topK: 5 }));
    console.log();
  } else {
    demo();
  }
}

main();
