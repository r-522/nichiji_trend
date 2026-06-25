import type { AgentCard } from "../a2a/index.js";
import { type AgentExecutor, type RequestContext } from "../a2a/index.js";

/**
 * Keyword-extraction agent. A deterministic stand-in for an LLM: it ranks the
 * most frequent significant words in the input. Swap `extract()` for a real
 * model call to make it production-grade — the A2A surface stays identical.
 */
export class KeywordAgent implements AgentExecutor {
  static card(url: string): AgentCard {
    return {
      protocolVersion: "0.3.0",
      name: "Keyword Extraction Agent",
      description: "Extracts the most salient keywords from a block of text.",
      url,
      version: "1.0.0",
      provider: { organization: "a2a-agent-mesh" },
      capabilities: { streaming: true, stateTransitionHistory: true },
      defaultInputModes: ["text/plain"],
      defaultOutputModes: ["text/plain", "application/json"],
      skills: [
        {
          id: "extract-keywords",
          name: "Extract keywords",
          description: "Return the top keywords ranked by frequency.",
          tags: ["nlp", "keywords", "analysis"],
          examples: ["Pull the key terms from this article."],
        },
      ],
    };
  }

  async execute(ctx: RequestContext): Promise<void> {
    ctx.status("working", "Scanning text for salient terms…");
    const keywords = extract(ctx.text, 6);
    ctx.artifact(
      "keywords",
      [
        { kind: "text", text: keywords.join(", ") },
        { kind: "data", data: { keywords } },
      ],
      "Top keywords ranked by frequency",
    );
    ctx.complete("completed", `Found ${keywords.length} keywords.`);
  }
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for", "with",
  "is", "are", "was", "were", "be", "by", "as", "at", "it", "this", "that",
  "from", "we", "you", "they", "their", "its", "can", "will", "has", "have",
]);

function extract(text: string, n: number): string[] {
  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 4 || STOPWORDS.has(raw)) continue;
    counts.set(raw, (counts.get(raw) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([word]) => word);
}
