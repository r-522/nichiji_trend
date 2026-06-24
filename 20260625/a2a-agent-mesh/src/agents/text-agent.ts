/**
 * Text agent — an A2A worker that analyzes prose.
 *
 * Skill `text-stats`: returns word / character / sentence counts and the
 * most frequent words for whatever text it is handed.
 */
import { newId } from "../ids.ts";
import { A2AServer } from "../a2a-server.ts";
import type { AgentExecutor, ExecutionContext } from "../a2a-server.ts";
import { textOfParts } from "../a2a-client.ts";
import type { AgentCard } from "../types.ts";

export function textCard(url: string): AgentCard {
  return {
    protocolVersion: "0.3.0",
    name: "Text Agent",
    description: "Computes statistics about a block of text.",
    url,
    preferredTransport: "JSONRPC",
    version: "1.0.0",
    capabilities: { streaming: true, stateTransitionHistory: true },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain", "application/json"],
    provider: { organization: "a2a-agent-mesh" },
    skills: [
      {
        id: "text-stats",
        name: "text-stats",
        description: "Count words, characters and sentences; surface top words.",
        tags: ["nlp", "text", "analysis"],
        examples: ["Analyze: the quick brown fox jumps over the lazy dog."],
      },
    ],
  };
}

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  topWords: Array<{ word: string; count: number }>;
}

export function analyze(text: string): TextStats {
  const trimmed = text.trim();
  const words = trimmed.length ? trimmed.split(/\s+/) : [];
  const sentences = trimmed.length
    ? trimmed.split(/[.!?。！？]+/).filter((s) => s.trim().length > 0)
    : [];

  const freq = new Map<string, number>();
  for (const raw of words) {
    const w = raw.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (w) freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([word, count]) => ({ word, count }));

  return {
    words: words.length,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, "").length,
    sentences: sentences.length,
    topWords,
  };
}

const textExecutor: AgentExecutor = async function* (ctx: ExecutionContext) {
  const input = stripLabel(textOfParts(ctx.message.parts));
  yield { kind: "status", state: "working", text: "analyzing text" };

  const stats = analyze(input);
  const top = stats.topWords.map((t) => `${t.word}(${t.count})`).join(", ") || "—";
  const summary =
    `words=${stats.words}, characters=${stats.characters}, ` +
    `sentences=${stats.sentences}, top=[${top}]`;

  yield {
    kind: "artifact",
    artifact: {
      artifactId: newId("art"),
      name: "text-stats",
      parts: [
        { kind: "text", text: summary },
        { kind: "data", data: stats as unknown as Record<string, unknown> },
      ],
    },
  };
  yield { kind: "status", state: "completed", text: "analysis complete" };
};

/** Drop a leading "analyze:" style label so callers can prefix instructions. */
function stripLabel(text: string): string {
  return text.replace(/^\s*(analyze|analyse|text|stats)\s*:?\s*/i, "").trim();
}

export function buildTextServer(url: string): A2AServer {
  return new A2AServer(textCard(url), textExecutor);
}
