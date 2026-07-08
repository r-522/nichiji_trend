import type { AgentCard } from "../types.ts";
import type { AgentExecutor, RequestContext } from "../executor.ts";
import { messageText, textPart, dataPart } from "../parts.ts";

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for", "is",
  "are", "was", "were", "be", "with", "as", "by", "that", "this", "it", "at",
  "from", "into", "over", "than", "then", "so", "such", "can", "will", "has",
]);

/** Naive extractive summarizer: rank sentences by summed word frequency. */
export function summarize(text: string, maxSentences = 2): string {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= maxSentences) return text.trim();

  const freq = new Map<string, number>();
  for (const word of text.toLowerCase().match(/[a-z']+/g) ?? []) {
    if (STOPWORDS.has(word)) continue;
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }

  const scored = sentences.map((sentence, index) => {
    const words = sentence.toLowerCase().match(/[a-z']+/g) ?? [];
    const score = words.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0) / (words.length || 1);
    return { sentence, index, score };
  });

  return scored
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.index - b.index) // restore original order
    .map((s) => s.sentence)
    .join(" ");
}

class SummarizeExecutor implements AgentExecutor {
  async execute(ctx: RequestContext): Promise<void> {
    const source = messageText(ctx.message);
    const summary = summarize(source);
    const ratio = source.length ? summary.length / source.length : 1;
    ctx.updater.addArtifact(
      [
        textPart(summary),
        dataPart({ originalChars: source.length, summaryChars: summary.length, ratio }),
      ],
      "summary",
      "Extractive summary",
    );
    ctx.updater.complete(`Summarized ${source.length} chars down to ${summary.length}.`);
  }
}

export const summarizeAgentCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "Summarize Agent",
  description: "Produces a short extractive summary of a passage of text.",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  provider: { organization: "a2a-agent-mesh" },
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/plain", "application/json"],
  skills: [
    {
      id: "summarize",
      name: "Text Summarization",
      description: "Summarize a passage into its most salient sentences.",
      tags: ["summarize", "nlp", "text"],
      examples: ["<a multi-sentence paragraph>"],
    },
  ],
};

export const summarizeExecutor = new SummarizeExecutor();
