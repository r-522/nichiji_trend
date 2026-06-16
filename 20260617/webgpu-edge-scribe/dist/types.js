/**
 * Shared types for webgpu-edge-scribe.
 *
 * The app is built around a single small abstraction — {@link LlmEngine} — so the
 * UI never talks to WebLLM directly. That lets us swap in a deterministic
 * {@link MockEngine} for tests / unsupported browsers and the real WebGPU-backed
 * engine in production without touching any UI code.
 */
export {};
//# sourceMappingURL=types.js.map