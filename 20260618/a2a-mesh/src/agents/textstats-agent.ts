/**
 * Text-stats agent — analyzes a block of text and returns structured metrics
 * (word / character / sentence counts and the most frequent words).
 */

import { A2AServer, HandlerResult } from "../server.js";
import { AgentCard, Message } from "../types.js";

export const textStatsCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "textstats-agent",
  description: "Computes word, character and sentence statistics for text.",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  capabilities: { streaming: true, pushNotifications: false },
  defaultInputModes: ["text"],
  defaultOutputModes: ["data", "text"],
  skills: [
    {
      id: "analyze-text",
      name: "Analyze text",
      description: "Returns counts and top words for a passage of text.",
      tags: ["text", "analyze", "nlp"],
      examples: ["Analyze: the quick brown fox jumps over the lazy dog"],
    },
  ],
};

export interface TextStats {
  characters: number;
  words: number;
  sentences: number;
  topWords: Array<{ word: string; count: number }>;
}

export function analyze(text: string): TextStats {
  const words = text.match(/\b[\p{L}\p{N}']+\b/gu) ?? [];
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);

  const freq = new Map<string, number>();
  for (const w of words) {
    const key = w.toLowerCase();
    freq.set(key, (freq.get(key) ?? 0) + 1);
  }
  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([word, count]) => ({ word, count }));

  return {
    characters: [...text].length,
    words: words.length,
    sentences: sentences.length,
    topWords,
  };
}

export function handleTextStats(message: Message): HandlerResult {
  const text = message.parts
    .map((p) => (p.kind === "text" ? p.text : ""))
    .join(" ")
    .trim();
  const stats = analyze(text);
  const summary =
    `${stats.words} words, ${stats.characters} chars, ${stats.sentences} sentences; ` +
    `top: ${stats.topWords.map((t) => `${t.word}(${t.count})`).join(", ")}`;
  return {
    artifactName: "text-stats",
    parts: [
      { kind: "data", data: { ...stats } },
      { kind: "text", text: summary },
    ],
  };
}

export function createTextStatsAgent(): A2AServer {
  return new A2AServer(structuredClone(textStatsCard), handleTextStats);
}
