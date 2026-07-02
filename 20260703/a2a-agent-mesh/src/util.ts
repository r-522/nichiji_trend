/** Small dependency-free helpers shared across the A2A implementation. */

import type { Message, Part, TextPart } from "./types.ts";

let counter = 0;

/**
 * Generate a reasonably unique id without pulling in `uuid`. Combines a
 * monotonic counter with a random suffix — good enough for task/message ids
 * inside a single process and for demos.
 */
export function newId(prefix = "id"): string {
  counter = (counter + 1) % Number.MAX_SAFE_INTEGER;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${counter.toString(36)}-${rand}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Build a user/agent Message carrying a single text part. */
export function textMessage(
  role: "user" | "agent",
  text: string,
  extra: Partial<Message> = {},
): Message {
  return {
    kind: "message",
    role,
    parts: [{ kind: "text", text }],
    messageId: newId("msg"),
    ...extra,
  };
}

/** Concatenate all text parts of a message into a single string. */
export function messageText(message: Message): string {
  return message.parts
    .filter((p): p is TextPart => p.kind === "text")
    .map((p) => p.text)
    .join("");
}

export function textPart(text: string): Part {
  return { kind: "text", text };
}
