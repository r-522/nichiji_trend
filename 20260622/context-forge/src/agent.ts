// The agentic-RAG control loop.
//
// Unlike naive "retrieve-then-generate", an agent plans, retrieves
// iteratively, critiques its own coverage, and refines until the question is
// well-covered or an iteration budget is hit. This is the "agentic RAG is the
// new baseline" pattern from June-2026 trend coverage — implemented here with
// deterministic, LLM-free heuristics so it runs offline.

import type {
  AgentResult,
  AgentStep,
  ContextBudget,
  ScoredChunk,
  SubQuery,
} from "./types.ts";
import { HybridRetriever } from "./retriever.ts";
import { packContext } from "./contextBudget.ts";
import { termize } from "./tokenizer.ts";

export interface AgentOptions {
  maxIterations: number;
  perQueryTopK: number;
  budget: ContextBudget;
  coverageTarget: number;
}

export const DEFAULT_OPTIONS: AgentOptions = {
  maxIterations: 3,
  perQueryTopK: 5,
  coverageTarget: 0.8,
  budget: { total: 1024, reservedSystem: 120, reservedOutput: 256 },
};

export class AgenticRag {
  private retriever: HybridRetriever;

  constructor(retriever: HybridRetriever) {
    this.retriever = retriever;
  }

  run(query: string, opts: Partial<AgentOptions> = {}): AgentResult {
    const o = { ...DEFAULT_OPTIONS, ...opts };
    const steps: AgentStep[] = [];
    const pool = new Map<string, ScoredChunk>();
    let gaps = termize(query);

    for (let i = 0; i < o.maxIterations; i++) {
      const subQueries = this.plan(query, gaps, i);
      const retrieved: ScoredChunk[] = [];
      for (const sq of subQueries) {
        for (const hit of this.retriever.search(sq.text, o.perQueryTopK)) {
          retrieved.push(hit);
          // Keep the best-scoring instance of each chunk across sub-queries.
          const prev = pool.get(hit.chunk.id);
          if (!prev || hit.score > prev.score) pool.set(hit.chunk.id, hit);
        }
      }

      const ranked = [...pool.values()].sort((a, b) => b.score - a.score);
      const { coverage, gaps: nextGaps } = this.critique(query, ranked);
      gaps = nextGaps;

      steps.push({
        iteration: i,
        subQueries,
        retrieved,
        coverage,
        gaps: nextGaps,
        note:
          coverage >= o.coverageTarget
            ? "coverage target met — stopping"
            : nextGaps.length === 0
              ? "no residual gaps — stopping"
              : "residual gaps remain — refining sub-queries",
      });

      if (coverage >= o.coverageTarget || nextGaps.length === 0) break;
    }

    const ranked = [...pool.values()].sort((a, b) => b.score - a.score);
    const context = packContext(ranked, o.budget);
    const answer = this.synthesize(query, context.packedChunks);
    return { query, steps, context, answer };
  }

  /** Plan: decompose the query, then target residual gaps on later passes. */
  private plan(query: string, gaps: string[], iteration: number): SubQuery[] {
    if (iteration === 0) {
      const subs: SubQuery[] = [
        { text: query, rationale: "verbatim user query" },
      ];
      const terms = termize(query);
      if (terms.length >= 3) {
        // A focused lexical variant biases BM25 toward the salient terms.
        subs.push({
          text: terms.slice(0, 4).join(" "),
          rationale: "salient-term variant to sharpen lexical recall",
        });
      }
      return subs;
    }
    // Refinement passes: chase whatever the critic still finds uncovered.
    return gaps.slice(0, 3).map((g) => ({
      text: `${query} ${g}`,
      rationale: `refine toward uncovered term "${g}"`,
    }));
  }

  /**
   * Critique: how well do retrieved chunks cover the query's salient terms?
   * Coverage = fraction of query terms present in the retrieved text. Residual
   * terms become the next iteration's gaps. A cheap stand-in for an
   * LLM-as-critic, but it produces the same iterate-until-covered behaviour.
   */
  private critique(
    query: string,
    ranked: ScoredChunk[],
  ): { coverage: number; gaps: string[] } {
    const qTerms = [...new Set(termize(query))];
    if (qTerms.length === 0) return { coverage: 1, gaps: [] };
    const corpus = new Set<string>();
    for (const r of ranked.slice(0, 8)) {
      for (const t of termize(r.chunk.text)) corpus.add(t);
    }
    const gaps = qTerms.filter((t) => !corpus.has(t));
    const coverage = (qTerms.length - gaps.length) / qTerms.length;
    return { coverage, gaps };
  }

  /**
   * Synthesize an extractive answer from the engineered context. With no LLM
   * available offline, we surface the highest-value sentences that overlap the
   * query — proving the *context* fed to a model is correct and well-grounded.
   */
  private synthesize(query: string, packed: ScoredChunk[]): string {
    const qTerms = new Set(termize(query));
    type Cand = { text: string; score: number; title: string };
    const cands: Cand[] = [];
    for (const item of packed) {
      for (const sent of item.chunk.text.split(/(?<=[.!?])\s+/)) {
        const terms = termize(sent);
        if (terms.length === 0) continue;
        const overlap = terms.filter((t) => qTerms.has(t)).length;
        if (overlap === 0) continue;
        cands.push({
          text: sent.trim(),
          score: overlap / Math.sqrt(terms.length) + item.score,
          title: item.chunk.title,
        });
      }
    }
    if (cands.length === 0) {
      return "No grounded sentences matched the query in the engineered context.";
    }
    const top = cands.sort((a, b) => b.score - a.score).slice(0, 3);
    return top.map((c) => `• ${c.text}  [${c.title}]`).join("\n");
  }
}
