/**
 * GEO (Generative Engine Optimization) content scorer.
 *
 * Scores a single page for how citable it is by AI answer engines
 * (ChatGPT Search, Perplexity, Gemini, Google AI Overviews). The weights and
 * rationale are grounded in 2026 GEO research:
 *
 *   - Princeton GEO study: quotations ≈ +41%, statistics ≈ +32%,
 *     inline citations ≈ +30% lift in AI citations.
 *   - "Definition-first" answer-up-front phrasing ≈ 2.1× citation rate.
 *   - Structural retrievability (headings, Q&A/FAQ) ≈ +17.3%.
 *   - Freshness: recently-updated content is cited ~4.3× more often.
 *   - Schema / JSON-LD markup ≈ +67% LLM discoverability (HTML only).
 *
 * The factors are heuristic proxies, not a guarantee of ranking — the tool is a
 * writing aid that turns those research findings into an actionable checklist.
 */
import { ScoreFactor, ScoreReport } from "./types.js";
import { splitFrontmatter, toPlainText } from "./lib/markdown.js";

export interface ScoreOptions {
  /** Treat input as HTML (enables schema/JSON-LD detection). */
  isHtml?: boolean;
  /** Reference "now" year for freshness, e.g. 2026. */
  currentYear?: number;
}

export function score(raw: string, opts: ScoreOptions = {}): ScoreReport {
  const { frontmatter, body } = splitFrontmatter(raw);
  const text = toPlainText(body);
  const sentences = splitSentences(text);
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const factors: ScoreFactor[] = [
    statisticsFactor(text, sentences),
    quotationFactor(raw, text),
    citationFactor(body, opts.isHtml ?? false),
    definitionFirstFactor(sentences),
    structureFactor(raw, opts.isHtml ?? false),
    freshnessFactor(raw, frontmatter, opts.currentYear ?? 2026),
    schemaFactor(raw, opts.isHtml ?? false),
    depthFactor(wordCount),
  ];

  const totalWeight = factors.reduce((s, f) => s + f.weight, 0);
  const raw01 = factors.reduce((s, f) => s + f.ratio * f.weight, 0) / totalWeight;
  const score = Math.round(raw01 * 100);

  return {
    score,
    grade: gradeFor(score),
    factors,
    recommendations: recommend(factors),
    wordCount,
  };
}

/* --------------------------------- factors -------------------------------- */

function statisticsFactor(text: string, sentences: string[]): ScoreFactor {
  const stats = text.match(/\b\d[\d,.]*\s?(%|percent|x|×|k\b|m\b|bn\b|billion|million|thousand)?/gi) ?? [];
  const density = sentences.length ? stats.length / sentences.length : 0;
  // ~1 stat every 4 sentences saturates the factor.
  const ratio = clamp(density / 0.25);
  return {
    key: "statistics",
    label: "Statistics & concrete numbers",
    ratio,
    weight: 1.6,
    detail: `${stats.length} numeric data point(s) across ${sentences.length} sentence(s).`,
    rationale: "Passages with statistics earn ~+32% more AI citations (Princeton GEO study).",
  };
}

function quotationFactor(raw: string, text: string): ScoreFactor {
  const blockquotes = raw.match(/^\s{0,3}>\s+\S/gm)?.length ?? 0;
  const inlineQuotes = text.match(/[“"][^“”"]{15,}[”"]/g)?.length ?? 0;
  const total = blockquotes + inlineQuotes;
  const ratio = clamp(total / 2); // two solid quotations saturate.
  return {
    key: "quotations",
    label: "Quotations & expert voices",
    ratio,
    weight: 1.4,
    detail: `${blockquotes} blockquote(s) + ${inlineQuotes} inline quotation(s).`,
    rationale: "Direct quotations produce the single largest lift (~+41%) in AI citations.",
  };
}

function citationFactor(body: string, isHtml: boolean): ScoreFactor {
  const links = isHtml
    ? body.match(/<a\s[^>]*href=/gi)?.length ?? 0
    : body.match(/\[[^\]]+\]\([^)]+\)/g)?.length ?? 0;
  const external = isHtml
    ? body.match(/href=["']https?:\/\//gi)?.length ?? 0
    : body.match(/\]\(https?:\/\//g)?.length ?? 0;
  const ratio = clamp((links + external) / 5);
  return {
    key: "citations",
    label: "Inline citations & outbound links",
    ratio,
    weight: 1.2,
    detail: `${links} link(s), ${external} of them external sources.`,
    rationale: "Inline citations to authoritative sources lift AI citations ~+30%.",
  };
}

function definitionFirstFactor(sentences: string[]): ScoreFactor {
  const first = sentences.slice(0, 3);
  const defPattern =
    /\b(is|are|refers to|means|is defined as|describes|is a|is an)\b/i;
  const hits = first.filter((s) => defPattern.test(s)).length;
  const ratio = clamp(hits / 1); // one clear definition up front is enough.
  return {
    key: "definition-first",
    label: "Answer-up-front / definition lead",
    ratio,
    weight: 1.5,
    detail: hits
      ? "Opens with a definition-style sentence."
      : "No definition-style sentence in the first 3 sentences.",
    rationale: "Definition-first phrasing raises citation rate ~2.1× (answer-up-front pattern).",
  };
}

function structureFactor(raw: string, isHtml: boolean): ScoreFactor {
  const headings = isHtml
    ? raw.match(/<h[1-6][^>]*>/gi)?.length ?? 0
    : raw.match(/^#{1,6}\s+\S/gm)?.length ?? 0;
  const lists = isHtml
    ? raw.match(/<(ul|ol)[^>]*>/gi)?.length ?? 0
    : raw.match(/^\s*([-*]|\d+\.)\s+\S/gm)?.length ?? 0;
  const faq = /\b(FAQ|frequently asked|Q:|Q&A|よくある質問)\b/i.test(raw) ? 1 : 0;
  const ratio = clamp((Math.min(headings, 4) / 4) * 0.6 + clamp(lists / 3) * 0.3 + faq * 0.1);
  return {
    key: "structure",
    label: "Retrievable structure (headings, lists, FAQ)",
    ratio,
    weight: 1.1,
    detail: `${headings} heading(s), ${lists} list block(s)${faq ? ", FAQ detected" : ""}.`,
    rationale: "Chunkable structure improves AI citation rates ~+17.3% across engines.",
  };
}

function freshnessFactor(
  raw: string,
  frontmatter: Record<string, string>,
  currentYear: number,
): ScoreFactor {
  const dateStr =
    frontmatter.date ||
    frontmatter.updated ||
    frontmatter.lastmod ||
    (raw.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/)?.[0] ?? "");
  const yearMatch = dateStr.match(/20\d{2}/);
  const year = yearMatch ? Number(yearMatch[0]) : null;
  let ratio = 0;
  let detail = "No date signal found; AI engines strongly favour dated, fresh content.";
  if (year !== null) {
    const age = currentYear - year;
    ratio = age <= 0 ? 1 : age === 1 ? 0.7 : age === 2 ? 0.4 : 0.15;
    detail = `Date signal "${dateStr}" (~${Math.max(age, 0)} year(s) old).`;
  }
  return {
    key: "freshness",
    label: "Freshness / explicit dates",
    ratio,
    weight: 1.0,
    detail,
    rationale: "Recently updated content is cited ~4.3× more often; ~85% of citations are <2 years old.",
  };
}

function schemaFactor(raw: string, isHtml: boolean): ScoreFactor {
  if (!isHtml) {
    return {
      key: "schema",
      label: "Structured data (JSON-LD) — HTML only",
      ratio: 0.5, // neutral for Markdown; not penalised heavily.
      weight: 0.5,
      detail: "Markdown input: JSON-LD not applicable (published HTML should add it).",
      rationale: "Schema markup boosts LLM discoverability ~+67% on HTML pages.",
    };
  }
  const hasJsonLd = /<script[^>]+application\/ld\+json/i.test(raw);
  return {
    key: "schema",
    label: "Structured data (JSON-LD)",
    ratio: hasJsonLd ? 1 : 0,
    weight: 0.9,
    detail: hasJsonLd ? "JSON-LD block present." : "No JSON-LD structured data found.",
    rationale: "Schema markup boosts LLM discoverability ~+67% on HTML pages.",
  };
}

function depthFactor(wordCount: number): ScoreFactor {
  // Too thin gets ignored; ~600+ words reads as substantive.
  const ratio = clamp(wordCount / 600);
  return {
    key: "depth",
    label: "Content depth",
    ratio,
    weight: 0.7,
    detail: `${wordCount} words.`,
    rationale: "Thin pages are rarely retrieved; substantive coverage aids extraction.",
  };
}

/* -------------------------------- helpers --------------------------------- */

function recommend(factors: ScoreFactor[]): string[] {
  const tips: Record<string, string> = {
    statistics: "Add concrete statistics and figures to key passages (e.g. “cut latency by 38%”).",
    quotations: "Include a direct quotation from an expert or primary source.",
    citations: "Cite and link to authoritative external sources inline.",
    "definition-first": "Open the page/section with a one-sentence definition or direct answer.",
    structure: "Break content into descriptive headings, lists, and a short FAQ.",
    freshness: "Add or surface an explicit last-updated date and keep content current.",
    schema: "Embed JSON-LD structured data (Article/FAQ) in the published HTML.",
    depth: "Expand thin sections so each answer is self-contained.",
  };
  return factors
    .filter((f) => f.ratio < 0.6)
    .sort((a, b) => b.weight * (1 - b.ratio) - a.weight * (1 - a.ratio))
    .map((f) => tips[f.key])
    .filter(Boolean);
}

function gradeFor(score: number): string {
  if (score >= 85) return "A — highly citable";
  if (score >= 70) return "B — citable, minor gaps";
  if (score >= 55) return "C — needs GEO work";
  if (score >= 40) return "D — weak for AI search";
  return "F — unlikely to be cited";
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?。！？])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function clamp(n: number): number {
  return Math.max(0, Math.min(1, n));
}
