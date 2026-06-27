/**
 * Agentic Plan Caching (APC) — public API surface.
 *
 * A zero-dependency TypeScript implementation of test-time plan caching for
 * LLM agents: extract reusable plan templates from completed runs, match new
 * tasks by keyword + semantic similarity, adapt templates by slot binding, and
 * reuse them to cut planning cost and latency.
 */

export * from "./types";
export * from "./keywords";
export * from "./embedding";
export * from "./template";
export * from "./cache";
export * from "./planner";
export * from "./agent";
