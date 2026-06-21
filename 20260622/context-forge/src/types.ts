// Core domain types for the agentic-RAG / context-engineering pipeline.

/** A source document supplied to the knowledge base. */
export interface Document {
  id: string;
  title: string;
  text: string;
  tags?: string[];
}

/** A retrievable unit produced by chunking a Document. */
export interface Chunk {
  id: string;
  docId: string;
  title: string;
  text: string;
  /** Index of the chunk within its parent document. */
  ordinal: number;
  /** Cached dense vector for the chunk (filled by the embedder). */
  vector?: Float64Array;
  /** Estimated token cost of the chunk's text. */
  tokens: number;
}

/** A scored chunk returned by a retriever. */
export interface ScoredChunk {
  chunk: Chunk;
  score: number;
  /** Which retriever(s) surfaced this chunk, for explainability. */
  via: string[];
}

/** A single sub-question produced while planning the query. */
export interface SubQuery {
  text: string;
  /** Why the planner generated this sub-question. */
  rationale: string;
}

/** The outcome of one agentic retrieve→critique iteration. */
export interface AgentStep {
  iteration: number;
  subQueries: SubQuery[];
  retrieved: ScoredChunk[];
  /** Coverage score in [0,1] estimated by the critic. */
  coverage: number;
  /** Terms the critic judged still uncovered, driving the next loop. */
  gaps: string[];
  note: string;
}

/** The token budget allocated to the engineered context window. */
export interface ContextBudget {
  /** Total tokens the model context window can hold. */
  total: number;
  /** Tokens reserved for the system prompt / instructions. */
  reservedSystem: number;
  /** Tokens reserved for the model's answer. */
  reservedOutput: number;
}

/** Final, packed context ready to hand to a model. */
export interface EngineeredContext {
  packedChunks: ScoredChunk[];
  usedTokens: number;
  availableTokens: number;
  /** Chunks dropped because the budget ran out, for transparency. */
  dropped: ScoredChunk[];
}

/** The full result of running a query through the agent. */
export interface AgentResult {
  query: string;
  steps: AgentStep[];
  context: EngineeredContext;
  answer: string;
}
