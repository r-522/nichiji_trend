import type { Message, Part, TextPart, DataPart } from "./types.ts";

export function textPart(text: string): TextPart {
  return { kind: "text", text };
}

export function dataPart(data: Record<string, unknown>): DataPart {
  return { kind: "data", data };
}

/** Concatenate all TextPart contents of a message into a single string. */
export function messageText(message: Message): string {
  return message.parts
    .filter((p): p is TextPart => p.kind === "text")
    .map((p) => p.text)
    .join("\n")
    .trim();
}

/** Collect all DataParts from a list of parts. */
export function dataParts(parts: Part[]): DataPart[] {
  return parts.filter((p): p is DataPart => p.kind === "data");
}
