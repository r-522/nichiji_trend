/**
 * Task → prompt construction.
 *
 * Pure functions only: no DOM, no engine. This is the part of the app that is
 * exhaustively unit-tested (see test/prompts.test.mjs) because prompt quality is
 * what actually determines output quality on a small on-device model.
 */
import type { ChatMessage, TaskDef, TaskId } from "./types.js";
export declare const TASKS: readonly TaskDef[];
/**
 * Build the chat messages for a given task.
 *
 * @param task The selected task.
 * @param text The user's source text (required for every task).
 * @param arg  Task-specific argument (tone, language, question). May be empty.
 */
export declare function buildMessages(task: TaskId, text: string, arg: string): ChatMessage[];
