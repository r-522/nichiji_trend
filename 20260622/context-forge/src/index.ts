// CLI entry point. Builds the index from the offline corpus, runs a query
// through the agentic-RAG loop, and prints a transparent trace of planning,
// iterative retrieval, critique, and the final budget-packed context.
//
// Usage:
//   node --experimental-strip-types src/index.ts "your question here"
//   npm start -- "your question here"

import { KNOWLEDGE_BASE } from "./knowledgeBase.ts";
import { chunkAll } from "./chunker.ts";
import { HybridRetriever } from "./retriever.ts";
import { AgenticRag, DEFAULT_OPTIONS } from "./agent.ts";
import type { AgentResult } from "./types.ts";

export function buildAgent(): AgenticRag {
  const chunks = chunkAll(KNOWLEDGE_BASE, { targetTokens: 80, overlapSentences: 1 });
  return new AgenticRag(new HybridRetriever(chunks));
}

function render(result: AgentResult): void {
  const { query, steps, context, answer } = result;
  console.log("=".repeat(72));
  console.log(`QUERY: ${query}`);
  console.log("=".repeat(72));

  for (const step of steps) {
    console.log(`\n── Iteration ${step.iteration} ──────────────────────────`);
    console.log("  Sub-queries:");
    for (const sq of step.subQueries) {
      console.log(`    • "${sq.text}"  (${sq.rationale})`);
    }
    console.log(`  Coverage: ${(step.coverage * 100).toFixed(0)}%`);
    if (step.gaps.length) console.log(`  Residual gaps: ${step.gaps.join(", ")}`);
    console.log(`  Decision: ${step.note}`);
  }

  console.log("\n── Engineered context (budget-packed) ──────────────");
  console.log(
    `  Budget: ${context.usedTokens}/${context.availableTokens} tokens used` +
      `  |  ${context.packedChunks.length} chunks packed, ${context.dropped.length} dropped`,
  );
  for (const item of context.packedChunks) {
    console.log(
      `    [${item.score.toFixed(4)}] ${item.chunk.title} #${item.chunk.ordinal}` +
        `  via ${item.via.join("+")}  (${item.chunk.tokens} tok)`,
    );
  }

  console.log("\n── Grounded answer (extractive synthesis) ──────────");
  console.log(answer.split("\n").map((l) => "  " + l).join("\n"));
  console.log();
}

function main(): void {
  const args = process.argv.slice(2);
  const queries = args.length
    ? [args.join(" ")]
    : [
        "How does agentic RAG reduce hallucination?",
        "Why use hybrid retrieval and token budgets for context engineering?",
        "Can small language models run on-device at the edge?",
      ];

  const agent = buildAgent();
  for (const q of queries) {
    render(agent.run(q, DEFAULT_OPTIONS));
  }
}

// Run only when executed directly (not when imported by tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
