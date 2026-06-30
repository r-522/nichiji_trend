/**
 * Task-to-skill matching. This implements the decision the Activation stage
 * depends on: given a free-text task, which skills' descriptions are relevant
 * enough to promote from Discovery to Activation?
 *
 * Scoring is a lightweight bag-of-words overlap (Jaccard-like) between the task
 * tokens and each skill's name + description + keywords, with a small boost for
 * exact keyword hits. No external NLP dependencies.
 */
import type { SkillCard, SkillFrontmatter, SkillMatch } from "./types.ts";

const STOP_WORDS = new Set([
  "a", "an", "the", "to", "of", "and", "or", "for", "with", "from", "in", "on",
  "at", "by", "is", "are", "be", "this", "that", "it", "as", "into", "my", "i",
  "want", "need", "please", "can", "you", "me", "how", "do", "does",
]);

/** Tokenize text into lowercase, de-stopworded word tokens. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

/** Build the searchable token set for a skill (name + description + keywords). */
function skillTokens(card: SkillCard, keywords: string[] | undefined): Set<string> {
  const tokens = new Set<string>();
  for (const t of tokenize(card.name.replace(/-/g, " "))) tokens.add(t);
  for (const t of tokenize(card.description)) tokens.add(t);
  for (const kw of keywords ?? []) {
    for (const t of tokenize(kw)) tokens.add(t);
  }
  return tokens;
}

/**
 * Score a single skill against a pre-tokenized query. Returns a value in
 * [0, 1]: the fraction of query terms found in the skill, lightly boosted by
 * coverage of the skill's own keyword tokens.
 */
export function scoreSkill(
  queryTokens: string[],
  card: SkillCard,
  keywords?: string[],
): SkillMatch {
  const skillSet = skillTokens(card, keywords);
  const matched: string[] = [];
  const seen = new Set<string>();

  for (const q of queryTokens) {
    if (seen.has(q)) continue;
    seen.add(q);
    if (skillSet.has(q)) matched.push(q);
  }

  const uniqueQuery = seen.size || 1;
  const coverage = matched.length / uniqueQuery; // how much of the query is met
  const keywordHits = (keywords ?? [])
    .flatMap((kw) => tokenize(kw))
    .filter((t) => queryTokens.includes(t)).length;
  const boost = Math.min(0.15, keywordHits * 0.05);

  const score = Math.min(1, coverage + (matched.length > 0 ? boost : 0));
  return { card, score, matchedTerms: matched };
}

export interface MatchOptions {
  /** Minimum score required for a skill to be considered "activated". */
  threshold?: number;
  /** Maximum number of matches to return. */
  limit?: number;
}

/**
 * Rank skills against a task. Each card may carry its frontmatter keywords via
 * the parallel `metaByName` map so scoring can use them.
 */
export function matchSkills(
  task: string,
  cards: SkillCard[],
  metaByName: Map<string, SkillFrontmatter>,
  options: MatchOptions = {},
): SkillMatch[] {
  const { threshold = 0.2, limit = 10 } = options;
  const queryTokens = tokenize(task);

  return cards
    .map((card) => scoreSkill(queryTokens, card, metaByName.get(card.name)?.keywords))
    .filter((m) => m.score >= threshold && m.matchedTerms.length > 0)
    .sort((a, b) => b.score - a.score || a.card.name.localeCompare(b.card.name))
    .slice(0, limit);
}
