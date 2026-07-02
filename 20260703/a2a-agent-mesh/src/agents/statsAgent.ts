/**
 * Text-stats agent — a leaf A2A skill agent.
 *
 * Computes simple linguistic statistics for the input text and returns them
 * as a structured DataPart artifact. Pure, deterministic logic.
 */

import type { AgentCard, Message, StreamEvent, Task } from "../types.ts";
import { PROTOCOL_VERSION } from "../types.ts";
import type { AgentExecutor } from "../executor.ts";
import { status, artifact } from "../executor.ts";
import { messageText } from "../util.ts";

function analyze(text: string) {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const sentences = trimmed ? trimmed.split(/[.!?。！？]+/).filter(Boolean).length : 0;
  const chars = [...trimmed].length;
  // ~200 wpm reading speed.
  const readingSeconds = Math.round((words / 200) * 60);
  return { chars, words, sentences, readingSeconds };
}

export const statsCard: AgentCard = {
  protocolVersion: PROTOCOL_VERSION,
  name: "Text Stats Agent",
  description: "Computes character/word/sentence statistics for text.",
  url: "http://127.0.0.1:0",
  version: "1.0.0",
  provider: { organization: "a2a-agent-mesh" },
  capabilities: { streaming: true },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["application/json"],
  skills: [
    {
      id: "text-stats",
      name: "Text statistics",
      description: "Count characters, words, sentences and estimate reading time.",
      tags: ["nlp", "analysis", "metrics"],
      examples: ["Analyze this paragraph."],
    },
  ],
};

export const statsExecutor: AgentExecutor = {
  async *execute(
    userMessage: Message,
    task: Task,
  ): AsyncGenerator<StreamEvent, void, unknown> {
    const input = messageText(userMessage);
    yield status(task, "working", "Analyzing text…");
    const metrics = analyze(input);
    yield artifact(task, "stats", [{ kind: "data", data: metrics }]);
    yield status(
      task,
      "completed",
      `${metrics.words} words, ${metrics.chars} chars, ~${metrics.readingSeconds}s read`,
    );
  },
};
