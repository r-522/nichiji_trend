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
import type { ChatMessage, GenerateOptions, LlmEngine, LoadProgress } from "./types.js";
/** Default on-device model: small enough for laptops, strong enough to be useful. */
export declare const DEFAULT_MODEL = "Qwen2.5-1.5B-Instruct-q4f16_1-MLC";
/** Feature-detect WebGPU without importing anything heavy. */
export declare function isWebGpuAvailable(): boolean;
/**
 * Real WebGPU-backed engine. All model code is loaded on demand so that a page
 * that never starts inference pays nothing.
 */
export declare class WebLLMEngine implements LlmEngine {
    readonly id: string;
    private engine;
    private initialised;
    constructor(modelId?: string);
    ready(): boolean;
    init(onProgress?: LoadProgress): Promise<void>;
    chat(messages: ChatMessage[], opts?: GenerateOptions): Promise<string>;
}
/**
 * Deterministic fallback engine. It does not call any model — it produces a
 * transparent, rule-based response so the full app (prompt building, streaming
 * UI, error handling) is exercisable without a GPU or network. This is what the
 * automated tests run against.
 */
export declare class MockEngine implements LlmEngine {
    readonly id = "mock-echo";
    private initialised;
    ready(): boolean;
    init(onProgress?: LoadProgress): Promise<void>;
    chat(messages: ChatMessage[], opts?: GenerateOptions): Promise<string>;
}
export declare function countWords(text: string): number;
/**
 * Pick the best engine for the current environment: real WebGPU engine when
 * available, deterministic mock otherwise.
 */
export declare function createEngine(modelId?: string): LlmEngine;
