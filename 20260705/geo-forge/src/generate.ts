/**
 * `llms.txt` generator.
 *
 * Emits a specification-compliant llms.txt (https://llmstxt.org/):
 *   - a single H1 with the project name (the only required element),
 *   - an optional blockquote summary,
 *   - optional free-form detail paragraphs,
 *   - zero or more H2 sections, each an unordered list of
 *     `- [name](url): notes` file links.
 *
 * With `full: true` it also produces an `llms-full.txt` that inlines the plain
 * text of every page, so an LLM can ingest the whole corpus in one fetch.
 */
import { Page } from "./types.js";
import { listContentFiles, readPage } from "./lib/walk.js";

export interface GenerateOptions {
  root: string;
  baseUrl: string;
  siteName: string;
  summary?: string;
  details?: string;
  full?: boolean;
}

export interface GenerateResult {
  llmsTxt: string;
  llmsFullTxt?: string;
  pageCount: number;
  sections: string[];
}

export function generate(opts: GenerateOptions): GenerateResult {
  const files = listContentFiles(opts.root);
  const pages = files.map((f) => readPage(opts.root, f, opts.baseUrl));

  const llmsTxt = renderIndex(pages, opts);
  const result: GenerateResult = {
    llmsTxt,
    pageCount: pages.length,
    sections: uniqueSections(pages),
  };
  if (opts.full) result.llmsFullTxt = renderFull(pages, opts);
  return result;
}

function renderIndex(pages: Page[], opts: GenerateOptions): string {
  const lines: string[] = [];
  lines.push(`# ${opts.siteName}`);
  lines.push("");

  const summary = opts.summary ?? deriveSummary(pages, opts.siteName);
  if (summary) {
    lines.push(`> ${summary}`);
    lines.push("");
  }

  if (opts.details) {
    lines.push(opts.details.trim());
    lines.push("");
  }

  // Group pages into H2 sections, preserving first-seen order.
  const bySection = groupBy(pages, (p) => p.section);
  for (const [section, sectionPages] of bySection) {
    lines.push(`## ${section}`);
    lines.push("");
    for (const page of sectionPages) {
      const note = page.summary ? `: ${collapse(page.summary)}` : "";
      lines.push(`- [${page.title}](${page.url})${note}`);
    }
    lines.push("");
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

function renderFull(pages: Page[], opts: GenerateOptions): string {
  const lines: string[] = [];
  lines.push(`# ${opts.siteName} — full content`);
  lines.push("");
  const summary = opts.summary ?? deriveSummary(pages, opts.siteName);
  if (summary) {
    lines.push(`> ${summary}`);
    lines.push("");
  }
  for (const page of pages) {
    lines.push("---");
    lines.push("");
    lines.push(`## ${page.title}`);
    lines.push(`Source: ${page.url}`);
    lines.push("");
    lines.push(page.text.trim());
    lines.push("");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

function deriveSummary(pages: Page[], siteName: string): string {
  const sections = uniqueSections(pages);
  const scope =
    sections.length > 1
      ? `${sections.slice(0, -1).join(", ")} and ${sections[sections.length - 1]}`
      : sections[0] ?? "documentation";
  return `${siteName} documentation covering ${scope}. ${pages.length} pages indexed for LLM retrieval.`;
}

function uniqueSections(pages: Page[]): string[] {
  return [...new Set(pages.map((p) => p.section))];
}

function groupBy<T, K>(items: T[], key: (t: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const bucket = map.get(k);
    if (bucket) bucket.push(item);
    else map.set(k, [item]);
  }
  return map;
}

function collapse(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}
