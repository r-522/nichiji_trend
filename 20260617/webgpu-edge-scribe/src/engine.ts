/**
 * Inference engines.
 *
 * Two implementations of {@link LlmEngine}:
 *
 *  - {@link WebLLMEngine}  — the real thing. Lazily imports @mlc-ai/web-llm from a
 *    CDN and runs a 4-bit quantized model on the GPU via WebGPU. Weights are
 *    cached in the browser (IndexedDB / Cache API) so the second visit is instant.
 *  - {@link MockEngine}    — a deterministic, dependency-free stand-in used by the
 *    unit tests and as an automatic fallback when the browser has no WebGPU.
 *
 * Keeping the CDN import behind a runtime variable (not a static `import`) means
 * `tsc` never tries to resolve the URL, and the rest of the codebase — including
 * the tests — stays fully typed and buildable offline.
 */
import type {
  ChatMessage,
  GenerateOptions,
  LlmEngine,
  LoadProgress,
} from "./types.js";

/** Default on-device model: small enough for laptops, strong enough to be useful. */
export const DEFAULT_MODEL = "Qwen2.5-1.5B-Instruct-q4f16_1-MLC";

/** Pinned WebLLM build. Bump deliberately, not implicitly. */
const WEBLLM_URL = "https://esm.run/@mlc-ai/web-llm@0.2.79";

/** Feature-detect WebGPU without importing anything heavy. */
export function isWebGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

/**
 * Real WebGPU-backed engine. All model code is loaded on demand so that a page
 * that never starts inference pays nothing.
 */
export class WebLLMEngine implements LlmEngine {
  readonly id: string;
  // `any` is intentional: the WebLLM module is resolved at runtime from a CDN.
  private engine: any = null;
  private initialised = false;

  constructor(modelId: string = DEFAULT_MODEL) {
    this.id = modelId;
  }

  ready(): boolean {
    return this.initialised;
  }

  async init(onProgress?: LoadProgress): Promise<void> {
    if (this.initialised) return;
    if (!isWebGpuAvailable()) {
      throw new Error("WebGPU is not available in this browser.");
    }
    const webllm = await import(/* @vite-ignore */ WEBLLM_URL);
    this.engine = await webllm.CreateMLCEngine(this.id, {
      initProgressCallback: (r: { progress: number; text: string }) =>
        onProgress?.({ progress: r.progress, text: r.text }),
    });
    this.initialised = true;
  }

  async chat(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    if (!this.engine) throw new Error("Engine not initialised — call init() first.");
    const stream = await this.engine.chat.completions.create({
      messages,
      stream: true,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 800,
    });
    let full = "";
    for await (const chunk of stream) {
      const delta: string = chunk.choices?.[0]?.delta?.content ?? "";
      if (delta) {
        full += delta;
        opts.onToken?.(delta, full);
      }
    }
    return full.trim();
  }
}

/**
 * Deterministic fallback engine. It does not call any model — it produces a
 * transparent, rule-based response so the full app (prompt building, streaming
 * UI, error handling) is exercisable without a GPU or network. This is what the
 * automated tests run against.
 */
export class MockEngine implements LlmEngine {
  readonly id = "mock-echo";
  private initialised = false;

  ready(): boolean {
    return this.initialised;
  }

  async init(onProgress?: LoadProgress): Promise<void> {
    // Simulate a short, bounded "download" so the progress UI has something to show.
    for (let i = 1; i <= 4; i++) {
      onProgress?.({ progress: i / 4, text: `Preparing mock engine (${i}/4)` });
    }
    this.initialised = true;
  }

  async chat(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    if (!this.initialised) throw new Error("Engine not initialised — call init() first.");
    const last = messages[messages.length - 1]?.content ?? "";
    const reply =
      "[mock engine — no model loaded]\n" +
      `Received ${countWords(last)} words. ` +
      "Run in a WebGPU-capable browser to get real on-device generation.";
    // Stream word-by-word so the UI path is identical to the real engine.
    let full = "";
    for (const word of reply.split(" ")) {
      const piece = full ? ` ${word}` : word;
      full += piece;
      opts.onToken?.(piece, full);
    }
    return full;
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/**
 * Pick the best engine for the current environment: real WebGPU engine when
 * available, deterministic mock otherwise.
 */
export function createEngine(modelId: string = DEFAULT_MODEL): LlmEngine {
  return isWebGpuAvailable() ? new WebLLMEngine(modelId) : new MockEngine();
}
