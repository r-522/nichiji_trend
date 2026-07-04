/**
 * Lightweight, dependency-free extraction helpers for Markdown and HTML.
 *
 * These are intentionally small heuristics rather than full parsers — geo-forge
 * only needs titles, summaries, plain text and a few structural signals, so a
 * real Markdown/HTML AST would be overkill (and would pull in dependencies that
 * stop this project from compiling with only the bundled TypeScript compiler).
 */

/** Split YAML-ish frontmatter (`--- ... ---`) off the top of a document. */
export function splitFrontmatter(raw: string): {
  frontmatter: Record<string, string>;
  body: string;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { frontmatter: {}, body: raw };

  const frontmatter: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line.trim());
    if (kv) frontmatter[kv[1].toLowerCase()] = stripQuotes(kv[2].trim());
  }
  return { frontmatter, body: raw.slice(match[0].length) };
}

function stripQuotes(s: string): string {
  return s.replace(/^["']|["']$/g, "");
}

/** Extract the first H1 (Markdown `# ` or HTML `<h1>`/`<title>`). */
export function extractTitle(raw: string): string | null {
  const mdH1 = /^#\s+(.+?)\s*$/m.exec(raw);
  if (mdH1) return stripInlineMarkup(mdH1[1]);

  const htmlH1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(raw);
  if (htmlH1) return stripTags(htmlH1[1]).trim();

  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
  if (title) return stripTags(title[1]).trim();

  return null;
}

/** Convert a document to rough plain text for scoring / inlining. */
export function toPlainText(raw: string): string {
  let text = raw;
  // Drop fenced code blocks — they skew statistics/number detection.
  text = text.replace(/```[\s\S]*?```/g, " ");
  text = text.replace(/<script[\s\S]*?<\/script>/gi, " ");
  text = text.replace(/<style[\s\S]*?<\/style>/gi, " ");
  text = stripTags(text);
  text = stripInlineMarkup(text);
  return text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** Strip HTML tags but keep their text content. */
export function stripTags(s: string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/** Remove common inline Markdown markers, keeping link text. */
export function stripInlineMarkup(s: string): string {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> text
    .replace(/[*_~`]{1,3}/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "");
}

/** First sentence of the body, used as a fallback summary. */
export function firstSentence(text: string): string {
  const clean = toPlainText(text).replace(/\s+/g, " ").trim();
  const m = /^(.*?[.!?。！？])(\s|$)/.exec(clean);
  const sentence = (m ? m[1] : clean).trim();
  return sentence.length > 200 ? sentence.slice(0, 197).trimEnd() + "…" : sentence;
}

/** Count Markdown/HTML headings, returning per-level tallies. */
export function countHeadings(raw: string): number {
  const md = raw.match(/^#{1,6}\s+\S/gm)?.length ?? 0;
  const html = raw.match(/<h[1-6][^>]*>/gi)?.length ?? 0;
  return md + html;
}
