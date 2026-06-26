import { Level, type Technique, type TechniqueContext } from '../types.js';
import { splitSegments, splitSentences, words } from '../text.js';
import { estimateTokens } from '../tokenizer.js';

/**
 * Query / relevance-aware sentence dropping to hit a token budget
 * (Level.Aggressive). This is the heart of LLMLingua / Selective-Context style
 * compression, done with a transparent, dependency-free TF-IDF ranker instead
 * of a neural scorer:
 *
 *   1. Break the text into ranking *units* — one per prose sentence, plus each
 *      fenced code block as a single atomic unit.
 *   2. Score every unit by the IDF-weighted information it carries. When a
 *      query is supplied, terms that appear in the query are boosted heavily so
 *      the units that actually answer it float to the top.
 *   3. Greedily keep the highest value-per-token units until the budget is
 *      reached, then re-emit the survivors in their original order.
 *
 * If no budget is set, or the text already fits, the input is returned unchanged.
 */
interface Unit {
  text: string;
  index: number;
  tokens: number;
  terms: string[];
  isCode: boolean;
}

const QUERY_BOOST = 6;

function buildUnits(text: string): Unit[] {
  const units: Unit[] = [];
  let index = 0;
  for (const seg of splitSegments(text)) {
    if (seg.code) {
      units.push(makeUnit(seg.text, index++, true));
    } else {
      for (const sentence of splitSentences(seg.text)) {
        if (sentence.trim() === '') continue;
        units.push(makeUnit(sentence, index++, false));
      }
    }
  }
  return units;
}

function makeUnit(text: string, index: number, isCode: boolean): Unit {
  return {
    text,
    index,
    isCode,
    tokens: Math.max(1, estimateTokens(text)),
    terms: words(text),
  };
}

function idfTable(units: Unit[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const u of units) {
    for (const t of new Set(u.terms)) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const n = units.length;
  const idf = new Map<string, number>();
  for (const [t, d] of df) idf.set(t, Math.log((n + 1) / (d + 1)) + 1);
  return idf;
}

function score(unit: Unit, idf: Map<string, number>, queryTerms: Set<string>): number {
  let s = 0;
  for (const t of new Set(unit.terms)) {
    let w = idf.get(t) ?? 1;
    if (queryTerms.size > 0 && queryTerms.has(t)) w *= QUERY_BOOST;
    s += w;
  }
  // Code blocks tend to be the payload of a retrieval task: nudge them up a bit.
  if (unit.isCode) s *= 1.15;
  return s;
}

function relevanceTrim(text: string, ctx: TechniqueContext): string {
  if (ctx.budget == null) return text;
  if (estimateTokens(text) <= ctx.budget) return text;

  const units = buildUnits(text);
  if (units.length <= 1) return text;

  const idf = idfTable(units);
  const queryTerms = new Set(ctx.query ? words(ctx.query) : []);

  // Rank by value-per-token (density), highest first.
  const ranked = units
    .map((u) => ({ u, density: score(u, idf, queryTerms) / u.tokens }))
    .sort((a, b) => b.density - a.density);

  const keep = new Set<number>();
  let used = 0;
  for (const { u } of ranked) {
    if (used + u.tokens > ctx.budget && keep.size > 0) continue;
    keep.add(u.index);
    used += u.tokens;
    if (used >= ctx.budget) break;
  }

  return units
    .filter((u) => keep.has(u.index))
    .sort((a, b) => a.index - b.index)
    .map((u) => u.text)
    .join('\n');
}

export const relevance: Technique = {
  name: 'relevance',
  lossy: true,
  minLevel: Level.Aggressive,
  apply: relevanceTrim,
};
