// Query -> skill routing.
//
// This is the heart of progressive disclosure: given a user/agent query, decide
// WHICH skills are relevant. Only those skills get their bodies (Level 1) and
// resources (Level 2) disclosed; everything else stays at cheap Level 0.
//
// The scorer is intentionally transparent (no embeddings, no network): keyword
// hits are weighted heavily, description-word overlap lightly. This mirrors the
// real-world finding that an explicit `keywords:`/trigger list in a skill is
// what reliably steers an agent to invoke it.

import type { Skill, SkillMatch } from "./types.js";

const KEYWORD_WEIGHT = 3;
const DESCRIPTION_WEIGHT = 1;
const STOPWORDS = new Set([
  "the", "a", "an", "to", "of", "in", "on", "for", "and", "or", "is", "are",
  "with", "how", "do", "i", "my", "me", "this", "that", "it", "can", "from",
]);

/** Lowercase, strip punctuation, drop stopwords. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * Score every skill against `query` and return matches above `threshold`,
 * best first. A threshold of 0 returns only skills with at least one hit.
 */
export function route(
  skills: Skill[],
  query: string,
  threshold = 0,
): SkillMatch[] {
  const queryTerms = new Set(tokenize(query));

  const matches: SkillMatch[] = skills.map((skill) => {
    const hits: string[] = [];
    let score = 0;

    // Keyword hits: a query term equals or is contained in a keyword phrase.
    for (const kw of skill.keywords) {
      const kwTerms = tokenize(kw);
      for (const term of queryTerms) {
        if (kwTerms.includes(term)) {
          score += KEYWORD_WEIGHT;
          hits.push(kw);
          break; // one query term matching this keyword is enough
        }
      }
    }

    // Description overlap: lighter signal.
    const descTerms = new Set(tokenize(skill.description));
    for (const term of queryTerms) {
      if (descTerms.has(term)) {
        score += DESCRIPTION_WEIGHT;
        hits.push(term);
      }
    }

    return { skill, score, hits: dedupe(hits) };
  });

  return matches
    .filter((m) => m.score > threshold)
    .sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id));
}

function dedupe(items: string[]): string[] {
  return [...new Set(items)];
}
