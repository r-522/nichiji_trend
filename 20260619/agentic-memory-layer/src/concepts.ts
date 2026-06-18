/**
 * A tiny concept lexicon used to enrich embeddings.
 *
 * Pure hashed bag-of-words only matches *identical* tokens, so "TypeScript" and
 * "programming language" would never overlap. A hosted embedding model bridges
 * that gap with learned semantics; offline we approximate it with a transparent
 * lexicon that tags known tokens with their concept categories. The tags are
 * appended to the token stream before hashing, so related sentences cluster.
 *
 * This is deliberately small and inspectable — extend it, or replace the whole
 * embedding module with a real embedder, to productionize.
 */

const LEXICON: Record<string, string[]> = {
  // programming languages -> shared "language/programming/code" concept
  typescript: ["language", "programming", "code"],
  javascript: ["language", "programming", "code"],
  python: ["language", "programming", "code"],
  go: ["language", "programming", "code"],
  golang: ["language", "programming", "code"],
  rust: ["language", "programming", "code"],
  zig: ["language", "programming", "code"],
  java: ["language", "programming", "code"],
  kotlin: ["language", "programming", "code"],
  coding: ["programming", "code"],
  code: ["programming"],
  backend: ["programming", "code"],

  // drinks
  coffee: ["drink", "beverage"],
  espresso: ["drink", "beverage"],
  tea: ["drink", "beverage"],

  // locations -> shared "location/place" concept
  kyoto: ["location", "place", "city"],
  tokyo: ["location", "place", "city"],
  osaka: ["location", "place", "city"],
  berlin: ["location", "place", "city"],
  live: ["location", "place"],
  lives: ["location", "place"],
  based: ["location", "place"],
  located: ["location", "place"],

  // work / identity
  robotics: ["work", "company", "tech"],
  startup: ["work", "company"],
  work: ["work", "job"],
  works: ["work", "job"],
  role: ["work", "job"],

  // time of day
  night: ["time"],
  morning: ["time"],
  late: ["time"],
};

/** Append concept tags for any known tokens. Unknown tokens pass through. */
export function expandConcepts(tokens: string[]): string[] {
  const out = [...tokens];
  for (const t of tokens) {
    const tags = LEXICON[t];
    if (tags) out.push(...tags);
  }
  return out;
}
