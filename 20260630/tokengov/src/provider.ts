// provider.ts — the LLM provider interface plus a deterministic offline mock.
//
// The governor is provider-agnostic: swap in a real client (Anthropic, OpenAI,
// a local GLM-5.2 server, etc.) by implementing `LlmProvider`. The mock here
// lets the whole app run and be tested with zero network access, returning a
// deterministic "quality" signal driven by the routed tier — higher tiers are
// modeled as producing better output, which is exactly the trade-off routing
// is meant to manage.

import { type ModelSpec } from "./pricing.ts";

export interface CompletionRequest {
  model: ModelSpec;
  prompt: string;
  inputTokens: number;
  maxOutputTokens: number;
  /** Intrinsic difficulty of the task in [0,1], from the router. */
  difficulty: number;
}

export interface CompletionResult {
  text: string;
  outputTokens: number;
  /** Estimated answer quality in [0,1]. */
  quality: number;
}

export interface LlmProvider {
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

/**
 * Deterministic mock. Quality rises with model capability and falls as the task
 * gets harder than the model can comfortably handle — this is what lets the
 * governor decide when a cheap tier is "good enough" vs. when to escalate.
 * No randomness, so tests are stable.
 */
export class MockProvider implements LlmProvider {
  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const { model, difficulty } = req;
    // Capability headroom over the task's difficulty drives quality.
    const headroom = model.capability - difficulty;
    const quality = clamp01(0.5 + headroom * 0.9);
    const outputTokens = Math.min(
      req.maxOutputTokens,
      Math.max(32, Math.round(req.inputTokens * 0.6)),
    );
    const text = `[${model.id}] handled task at difficulty ${difficulty.toFixed(2)} (q=${quality.toFixed(2)})`;
    return { text, outputTokens, quality: round(quality) };
  }
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}
function round(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}
