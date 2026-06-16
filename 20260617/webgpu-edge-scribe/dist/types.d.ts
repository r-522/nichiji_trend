/**
 * Shared types for webgpu-edge-scribe.
 *
 * The app is built around a single small abstraction — {@link LlmEngine} — so the
 * UI never talks to WebLLM directly. That lets us swap in a deterministic
 * {@link MockEngine} for tests / unsupported browsers and the real WebGPU-backed
 * engine in production without touching any UI code.
 */
export type Role = "system" | "user" | "assistant";
export interface ChatMessage {
    role: Role;
    content: string;
}
/** Progress callback fired while model weights stream into the browser. */
export type LoadProgress = (report: {
    progress: number;
    text: string;
}) => void;
/** Streaming token callback fired as the model decodes its answer. */
export type TokenCallback = (delta: string, full: string) => void;
export interface GenerateOptions {
    temperature?: number;
    maxTokens?: number;
    onToken?: TokenCallback;
}
/**
 * Minimal inference contract shared by the real and mock engines.
 * Everything the UI needs is expressed here.
 */
export interface LlmEngine {
    readonly id: string;
    /** Download + initialise the model. Safe to call repeatedly. */
    init(onProgress?: LoadProgress): Promise<void>;
    /** Run a chat completion. Resolves with the full assistant message. */
    chat(messages: ChatMessage[], opts?: GenerateOptions): Promise<string>;
    /** Whether the engine has finished {@link init}. */
    ready(): boolean;
}
/** A text task the studio knows how to perform. */
export type TaskId = "summarize" | "rewrite" | "translate" | "ask";
export interface TaskDef {
    id: TaskId;
    label: string;
    /** Hint shown in the UI for the optional second input (e.g. target language). */
    argLabel?: string;
    argPlaceholder?: string;
}
