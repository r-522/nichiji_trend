// Smoke + behavior tests using Node's built-in test runner (no dependencies).
//   node --experimental-strip-types --test

import { test } from "node:test";
import assert from "node:assert/strict";

import { estimateTokens, termize } from "../src/tokenizer.ts";
import { embed, cosine } from "../src/embedding.ts";
import { chunkAll } from "../src/chunker.ts";
import { HybridRetriever } from "../src/retriever.ts";
import { packContext } from "../src/contextBudget.ts";
import { AgenticRag } from "../src/agent.ts";
import { KNOWLEDGE_BASE } from "../src/knowledgeBase.ts";
import type { ScoredChunk } from "../src/types.ts";

test("token estimation is positive and monotonic", () => {
  assert.equal(estimateTokens(""), 0);
  assert.ok(estimateTokens("hello world foo") > estimateTokens("hello"));
});

test("termize drops stopwords and punctuation", () => {
  const terms = termize("The Agentic RAG, baseline!");
  assert.ok(terms.includes("agentic"));
  assert.ok(terms.includes("rag"));
  assert.ok(!terms.includes("the"));
});

test("embeddings are normalized; related text is closer than unrelated", () => {
  const a = embed("hybrid retrieval combines dense and sparse search");
  const b = embed("dense vector search and sparse bm25 retrieval");
  const c = embed("small language models run on edge devices");
  assert.ok(Math.abs(cosine(a, a) - 1) < 1e-9); // unit vector
  assert.ok(cosine(a, b) > cosine(a, c));
});

test("chunking yields non-empty chunks with token counts", () => {
  const chunks = chunkAll(KNOWLEDGE_BASE, { targetTokens: 60, overlapSentences: 1 });
  assert.ok(chunks.length >= KNOWLEDGE_BASE.length);
  for (const c of chunks) {
    assert.ok(c.text.length > 0);
    assert.ok(c.tokens > 0);
  }
});

test("hybrid retriever surfaces relevant chunk for a lexical query", () => {
  const chunks = chunkAll(KNOWLEDGE_BASE);
  const r = new HybridRetriever(chunks);
  const hits = r.search("reciprocal rank fusion bm25", 5);
  assert.ok(hits.length > 0);
  assert.equal(hits[0].chunk.docId, "hybrid-retrieval");
  assert.ok(hits[0].via.length >= 1);
});

test("context packing respects the token budget", () => {
  const chunks = chunkAll(KNOWLEDGE_BASE);
  const ranked: ScoredChunk[] = chunks.map((chunk, i) => ({
    chunk,
    score: 1 / (i + 1),
    via: ["test"],
  }));
  const budget = { total: 400, reservedSystem: 50, reservedOutput: 150 };
  const packed = packContext(ranked, budget);
  assert.ok(packed.usedTokens <= packed.availableTokens);
  assert.equal(packed.availableTokens, 200);
  assert.ok(packed.packedChunks.length > 0);
});

test("agent loop produces grounded answer and stops on coverage", () => {
  const chunks = chunkAll(KNOWLEDGE_BASE);
  const agent = new AgenticRag(new HybridRetriever(chunks));
  const result = agent.run("How does agentic RAG reduce hallucination?");
  assert.ok(result.steps.length >= 1);
  assert.ok(result.context.packedChunks.length > 0);
  assert.ok(result.answer.toLowerCase().includes("agentic"));
  // Should not exceed configured iteration ceiling.
  assert.ok(result.steps.length <= 3);
});
