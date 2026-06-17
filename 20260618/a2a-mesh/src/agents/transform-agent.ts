/**
 * Transform agent — applies a simple text transformation (uppercase, reverse
 * or title-case) selected via a `data` part, defaulting to uppercase.
 */

import { A2AServer, HandlerResult } from "../server.js";
import { AgentCard, Message } from "../types.js";

export const transformCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "transform-agent",
  description: "Transforms text (uppercase / reverse / title case).",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text", "data"],
  defaultOutputModes: ["text"],
  skills: [
    {
      id: "transform-text",
      name: "Transform text",
      description: "Applies a named transformation to input text.",
      tags: ["text", "transform"],
      examples: ["hello world", "reverse: hello"],
    },
  ],
};

type Mode = "upper" | "reverse" | "title";

export function transform(text: string, mode: Mode): string {
  switch (mode) {
    case "reverse":
      return [...text].reverse().join("");
    case "title":
      return text.replace(/\b\w/g, (c) => c.toUpperCase());
    case "upper":
    default:
      return text.toUpperCase();
  }
}

export function handleTransform(message: Message): HandlerResult {
  let text = "";
  let mode: Mode = "upper";
  for (const part of message.parts) {
    if (part.kind === "text") text += part.text;
    if (part.kind === "data") {
      if (typeof part.data.text === "string") text += part.data.text;
      if (part.data.mode === "reverse" || part.data.mode === "title" || part.data.mode === "upper") {
        mode = part.data.mode;
      }
    }
  }
  return {
    artifactName: "transformed-text",
    parts: [{ kind: "text", text: transform(text.trim(), mode) }],
  };
}

export function createTransformAgent(): A2AServer {
  return new A2AServer(structuredClone(transformCard), handleTransform);
}
