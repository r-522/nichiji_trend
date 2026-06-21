// A small offline corpus about the very trends this project demonstrates,
// so the demo is self-referential and easy to sanity-check.

import type { Document } from "./types.ts";

export const KNOWLEDGE_BASE: Document[] = [
  {
    id: "agentic-rag",
    title: "Agentic RAG",
    tags: ["rag", "agents"],
    text: `Agentic RAG is the 2026 baseline for grounded generation. Unlike naive retrieve-then-generate pipelines, an agentic system plans a query, retrieves iteratively, reasons with branching logic, critiques its own outputs, and learns from past failures. It can decompose a complex question into sub-questions, retrieve evidence for each, and stop once coverage is sufficient. This iterative loop reduces hallucination because the agent keeps searching until the question is well grounded.`,
  },
  {
    id: "context-engineering",
    title: "Context Engineering",
    tags: ["context", "prompting"],
    text: `Context engineering is the discipline of filling the model context window with exactly the right information: instructions, retrieved knowledge, memory, tool descriptions, and prior outputs, all structured so the model can use them effectively. The conversation has shifted from component hacks like re-ranker tuning to full end-to-end system design. Treating the context window as a finite token budget is central: packing too much irrelevant text causes context rot and raises cost, so engineers budget tokens and drop low-value chunks.`,
  },
  {
    id: "hybrid-retrieval",
    title: "Hybrid Retrieval",
    tags: ["retrieval", "search"],
    text: `Hybrid retrieval combines dense vector search with sparse lexical search such as BM25. Vector search captures semantic similarity, while BM25 nails exact terms like names, acronyms, and code symbols. In 2026, hybrid retrieval intent tripled and standalone vector databases lost adoption share. Reciprocal Rank Fusion merges the two rankings without needing a shared score scale, which is why it became the default fusion method.`,
  },
  {
    id: "slm-edge",
    title: "Small Language Models at the Edge",
    tags: ["slm", "edge"],
    text: `2026 is called the year of the small language model. SLMs such as compact task-specific models deliver most of the quality of large models on focused tasks at a fraction of the cost. Running them on-device at the edge keeps data private, removes cloud dependency, and enables real-time inference. Hardware like high-TOPS neural processing units lets laptops and phones run these models locally. A well fine-tuned small model can outperform a much larger general-purpose model on a narrow domain.`,
  },
  {
    id: "context-rot",
    title: "Context Rot and Token Budgets",
    tags: ["context", "budget"],
    text: `Context rot describes how model answer quality degrades as the prompt fills with low-relevance text. Long context windows are not free: every token costs money and dilutes attention. The remedy is a strict token budget. Reserve tokens for the system prompt and the expected output, then pack only the highest-value retrieved chunks into what remains. Deduplicate overlapping chunks so the budget is not wasted on repeated text.`,
  },
  {
    id: "evaluation",
    title: "Grounding and Evaluation",
    tags: ["eval", "grounding"],
    text: `Grounded generation means every claim in the answer is supported by retrieved evidence. Evaluation of RAG systems measures retrieval coverage, faithfulness of the answer to the sources, and answer relevance to the question. In 2026 retrieval-optimization investment overtook evaluation spending for the first time, but teams still track coverage to decide when an agent should stop retrieving.`,
  },
];
