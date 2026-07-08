import type { AgentCard } from "../types.ts";
import type { AgentExecutor, RequestContext } from "../executor.ts";
import { messageText, textPart, dataPart } from "../parts.ts";

/** Tiny offline EN->JA glossary. Enough to demonstrate the skill end to end. */
const GLOSSARY: Record<string, string> = {
  hello: "こんにちは",
  world: "世界",
  good: "良い",
  morning: "朝",
  agent: "エージェント",
  agents: "エージェント",
  protocol: "プロトコル",
  the: "その",
  is: "は",
  are: "は",
  future: "未来",
  of: "の",
  software: "ソフトウェア",
  hello_world: "ハローワールド",
  thank: "ありがとう",
  you: "あなた",
  and: "と",
  interoperability: "相互運用性",
};

export function translateEnToJa(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      const key = raw.toLowerCase().replace(/[^a-z_]/g, "");
      return GLOSSARY[key] ?? raw;
    })
    .join("");
}

class TranslateExecutor implements AgentExecutor {
  async execute(ctx: RequestContext): Promise<void> {
    const source = messageText(ctx.message);
    const translated = translateEnToJa(source);
    ctx.updater.addArtifact(
      [textPart(translated), dataPart({ source, target: translated, from: "en", to: "ja" })],
      "translation",
      "EN→JA translation",
    );
    ctx.updater.complete(`Translated to Japanese: ${translated}`);
  }
}

export const translateAgentCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "Translate Agent",
  description: "Translates short English text to Japanese using an offline glossary.",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  provider: { organization: "a2a-agent-mesh" },
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/plain", "application/json"],
  skills: [
    {
      id: "translate",
      name: "English to Japanese",
      description: "Translate English words/phrases to Japanese.",
      tags: ["translate", "language", "japanese", "nlp"],
      examples: ["hello world", "the future of agents"],
    },
  ],
};

export const translateExecutor = new TranslateExecutor();
