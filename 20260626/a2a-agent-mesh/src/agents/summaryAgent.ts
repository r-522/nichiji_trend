import type { AgentCard } from "../a2a/index.js";
import { type AgentExecutor, type RequestContext } from "../a2a/index.js";

/**
 * Extractive summarization agent. Scores sentences by keyword density and
 * returns the highest-ranked ones in original order. Demonstrates a multi-step
 * task that streams a `working` status before emitting its artifact.
 */
export class SummaryAgent implements AgentExecutor {
  static card(url: string): AgentCard {
    return {
      protocolVersion: "0.3.0",
      name: "Summarization Agent",
      description: "Produces a short extractive summary of a longer text.",
      url,
      version: "1.0.0",
      provider: { organization: "a2a-agent-mesh" },
      capabilities: { streaming: true, stateTransitionHistory: true },
      defaultInputModes: ["text/plain"],
      defaultOutputModes: ["text/plain"],
      skills: [
        {
          id: "summarize",
          name: "Summarize text",
          description: "Return a 1–3 sentence extractive summary.",
          tags: ["nlp", "summarization"],
          examples: ["Summarize this report in two sentences."],
        },
      ],
    };
  }

  async execute(ctx: RequestContext): Promise<void> {
    ctx.status("working", "Ranking sentences…");
    const summary = summarize(ctx.text, 2);
    ctx.artifact("summary", [{ kind: "text", text: summary }], "Extractive summary");
    ctx.complete("completed", "Summary ready.");
  }
}

function summarize(text: string, maxSentences: number): string {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= maxSentences) return sentences.join(" ");

  // Word frequency across the whole document.
  const freq = new Map<string, number>();
  for (const word of words(text)) freq.set(word, (freq.get(word) ?? 0) + 1);

  const ranked = sentences
    .map((sentence, index) => {
      const ws = words(sentence);
      const score = ws.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0) / (ws.length || 1);
      return { sentence, index, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.index - b.index);

  return ranked.map((r) => r.sentence).join(" ");
}

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
}
