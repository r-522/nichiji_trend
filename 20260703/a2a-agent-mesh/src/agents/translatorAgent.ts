/**
 * Translator agent — a leaf A2A skill agent.
 *
 * Deterministic JA<->EN phrase translator (no LLM needed) so the demo runs
 * fully offline. Demonstrates streaming: emits a `working` status, a result
 * `artifact`, then a terminal `completed` status.
 */

import type { AgentCard, Message, StreamEvent, Task } from "../types.ts";
import { PROTOCOL_VERSION } from "../types.ts";
import type { AgentExecutor } from "../executor.ts";
import { status, artifact } from "../executor.ts";
import { messageText, textPart } from "../util.ts";

const DICTIONARY: Record<string, string> = {
  hello: "こんにちは",
  "good morning": "おはよう",
  "thank you": "ありがとう",
  "artificial intelligence": "人工知能",
  agent: "エージェント",
  protocol: "プロトコル",
  world: "世界",
  computer: "コンピュータ",
  "open source": "オープンソース",
};

function translate(text: string): string {
  const lower = text.toLowerCase().trim();
  if (DICTIONARY[lower]) return DICTIONARY[lower];
  // Word-by-word fallback, leaving unknown words as-is.
  return lower
    .split(/\s+/)
    .map((w) => DICTIONARY[w] ?? `〔${w}〕`)
    .join(" ");
}

export const translatorCard: AgentCard = {
  protocolVersion: PROTOCOL_VERSION,
  name: "Translator Agent",
  description: "Translates English text into Japanese.",
  url: "http://127.0.0.1:0", // rewritten on listen()
  version: "1.0.0",
  provider: { organization: "a2a-agent-mesh" },
  capabilities: { streaming: true, stateTransitionHistory: true },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/plain"],
  skills: [
    {
      id: "translate-en-ja",
      name: "English → Japanese",
      description: "Translate an English phrase into Japanese.",
      tags: ["translation", "japanese", "nlp"],
      examples: ["hello", "artificial intelligence"],
    },
  ],
};

export const translatorExecutor: AgentExecutor = {
  async *execute(
    userMessage: Message,
    task: Task,
  ): AsyncGenerator<StreamEvent, void, unknown> {
    const input = messageText(userMessage);
    yield status(task, "working", `Translating: "${input}"`);
    const result = translate(input);
    yield artifact(task, "translation", [textPart(result)]);
    yield status(task, "completed", result);
  },
};
