import { randomUUID } from "node:crypto";

/** Generate an RFC 4122 v4 UUID for tasks, messages, contexts and artifacts. */
export function newId(prefix?: string): string {
  const id = randomUUID();
  return prefix ? `${prefix}_${id}` : id;
}

/** ISO-8601 timestamp used in TaskStatus. */
export function now(): string {
  return new Date().toISOString();
}
